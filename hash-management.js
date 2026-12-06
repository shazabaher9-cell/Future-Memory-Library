
"use strict";

// ==========================================
// CONFIGURATION
// ==========================================

const DB_NAME = "futureMemoryLibraryFiles";
const DB_VERSION = 1;
const STORE_NAME = "resourceFiles";

const HASH_ALGORITHM = "SHA-256";
const CHECK_INTERVAL = 7 * 24 * 60 * 60 * 1000;

let resources = [];
let selectedResourceId = null;
let hashHistory = [];

let databasePromise = null;
let fileDatabaseAvailable = false;


// ==========================================
// HASH ACTIVITY LOG INTEGRATION
// ==========================================

async function logHashActivity(
    action,
    resource,
    details,
    status = "Success"
) {
    try {
        if (typeof window.logActivity !== "function") {
            console.error(
                "Activity Log is not available. Check script loading order."
            );
            return;
        }

        await window.logActivity({
            action: action,
            resource: resource,
            details: details,
            status: status
        });

    } catch (error) {
        console.error(
            "Unable to record Hash Activity:",
            error
        );
    }
}


// ==========================================
// PAGE INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {

    bindEvents();

    try {
        await window.adminAccessReady;

        if (
            window.currentAdminRole !== "admin" &&
            window.currentAdminRole !== "viewer"
        ) {
            showNotice("You do not have permission to access this page.");
            return;
        }

        await loadData();

        applyRolePermissions();

        renderEverything();

        // Only administrators need local file access
        // and automatic integrity checks.
        if (window.currentAdminRole === "admin") {

            try {
                await openFileDatabase();
                fileDatabaseAvailable = true;

            } catch (error) {
                console.error("Unable to open local file database:", error);

                showNotice(
                    "Hash records loaded, but local file storage is unavailable."
                );
            }

            if (fileDatabaseAvailable) {
                await runScheduledCheckIfDue();
            }
        }

        renderEverything();

    } catch (error) {
        console.error(
            "Unable to initialize Hash Management:",
            error
        );

        showNotice(
            "Unable to initialize Hash Management."
        );
    }
});


// ==========================================
// LOAD DATA FROM SUPABASE
// ==========================================

async function loadData() {

    try {
        const [
            resourcesResult,
            checksumsResult,
            historyResult
        ] = await Promise.all([

            supabaseClient
                .from("resources")
                .select("*")
                .order("id", { ascending: true }),

            supabaseClient
                .from("preservation_checksums")
                .select("*"),

            supabaseClient
                .from("preservation_history")
                .select("*")
                .order("checked_at", { ascending: false })
        ]);

        if (resourcesResult.error) {
            throw resourcesResult.error;
        }

        if (checksumsResult.error) {
            throw checksumsResult.error;
        }

        if (historyResult.error) {
            throw historyResult.error;
        }


        // Match checksum records with resources.
        const checksumsMap = new Map(
            checksumsResult.data.map(item => [
                String(item.resource_id),
                item
            ])
        );


        // Get the latest history entry for each resource.
        const latestHistoryMap = new Map();

        historyResult.data.forEach(entry => {

            const resourceId = String(entry.resource_id);

            if (!latestHistoryMap.has(resourceId)) {
                latestHistoryMap.set(resourceId, entry);
            }
        });


        // Load resources with their checksum information.
        resources = resourcesResult.data.map(resource => {

            const checksumRecord = checksumsMap.get(
                String(resource.id)
            );

            const latestHistory = latestHistoryMap.get(
                String(resource.id)
            );

            const integrityStatus =
                checksumRecord?.integrity_status || "Not Checked";

            const originalHash =
                checksumRecord?.checksum || "";

            const latestHash =
                checksumRecord?.latest_checksum ||
                originalHash;

            let hashStatus = "";

            if (originalHash) {

                if (latestHistory) {
                    hashStatus = normalizeResult(
                        latestHistory.result
                    );
                }

                if (!hashStatus || hashStatus === "unknown") {

                    hashStatus =
                        integrityStatus === "Verified"
                            ? "verified"
                            : integrityStatus === "Needs Review"
                                ? "changed"
                                : "";
                }
            }

            return {
                ...resource,

                originalHash,
                latestHash,

                hashAlgorithm:
                    checksumRecord?.algorithm || HASH_ALGORITHM,

                hashCreatedAt:
                    checksumRecord?.checksum_created_at || null,

                hashLastChecked:
                    checksumRecord?.last_checked_at || null,

                hashStatus,
                integrityStatus,

                fileName:
                    checksumRecord?.file_name || ""
            };
        });


        // Match history records with resource titles.
        const resourcesMap = new Map(
            resources.map(resource => [
                String(resource.id),
                resource
            ])
        );


        hashHistory = historyResult.data.map(entry => {

            const resource = resourcesMap.get(
                String(entry.resource_id)
            );

            return {
                id: entry.id,

                resourceId: entry.resource_id,

                resourceTitle:
                    resource?.title || "Unknown Resource",

                originalHash:
                    resource?.originalHash || "",

                calculatedHash:
                    entry.checksum || "",

                result: normalizeResult(entry.result),

                checkType:
                    entry.action || "manual",

                date: entry.checked_at
            };
        });


        console.log(
            "Hash data loaded from Supabase:",
            resources
        );

        console.log(
            "Hash history loaded:",
            hashHistory
        );

    } catch (error) {

        console.error(
            "Unable to load hash data:",
            error
        );

        resources = [];
        hashHistory = [];

        showNotice(
            "Unable to load hash data from Supabase. Check your connection and permissions."
        );

        throw error;
    }
}


// ==========================================
// NORMALIZE HISTORY RESULTS
// ==========================================

function normalizeResult(value) {

    const result = String(value || "").toLowerCase();

    if (result.includes("missing")) {
        return "missing";
    }

    if (
        result.includes("verified") ||
        result.includes("match")
    ) {
        return "verified";
    }

    if (
        result.includes("changed") ||
        result.includes("mismatch") ||
        result.includes("review")
    ) {
        return "changed";
    }

    return "unknown";
}


// ==========================================
// SAVE CHECKSUM RECORD TO SUPABASE
// ==========================================

async function saveChecksumRecord(resource) {

    const record = {

        resource_id: resource.id,

        checksum:
            resource.originalHash ||
            resource.checksum ||
            null,

        latest_checksum:
            resource.latestHash ||
            resource.latestChecksum ||
            resource.originalHash ||
            null,

        algorithm:
            resource.hashAlgorithm ||
            resource.checksumAlgorithm ||
            HASH_ALGORITHM,

        checksum_created_at:
            resource.hashCreatedAt ||
            resource.checksumCreatedAt ||
            null,

        last_checked_at:
            resource.hashLastChecked ||
            resource.lastIntegrityCheck ||
            null,

        integrity_status:
            resource.integrityStatus ||
            "Not Checked",

        file_name:
            resource.fileName || null
    };


    const { error } = await supabaseClient
        .from("preservation_checksums")
        .upsert(
            record,
            { onConflict: "resource_id" }
        );


    if (error) {

        console.error(
            "Unable to save checksum record:",
            error
        );

        throw error;
    }
}


// ==========================================
// EVENT LISTENERS
// ==========================================

function bindEvents() {

    const search = document.getElementById("hash-search");
    const filter = document.getElementById("hash-filter");

    const resourceSelect =
        document.getElementById("hash-resource-select");

    const registerButton =
        document.getElementById("register-hash");

    const checkButton =
        document.getElementById("run-hash-check");

    const exportButton =
        document.getElementById("export-hash-report");


    if (search) {
        search.addEventListener("input", renderResources);
    }

    if (filter) {
        filter.addEventListener("change", renderResources);
    }

    if (resourceSelect) {

        resourceSelect.addEventListener("change", event => {

            selectedResourceId =
                event.target.value || null;

            updateComparison();
        });
    }

    if (registerButton) {
        registerButton.addEventListener(
            "click",
            registerOriginalHash
        );
    }

    if (checkButton) {

        checkButton.addEventListener("click", () => {
            runIntegrityCheck("manual");
        });
    }

    if (exportButton) {
        exportButton.addEventListener(
            "click",
            exportReport
        );
    }
}


// ==========================================
// ROLE PERMISSIONS
// ==========================================

function applyRolePermissions() {

    const isViewer =
        window.currentAdminRole === "viewer";

    const registerButton =
        document.getElementById("register-hash");

    const checkButton =
        document.getElementById("run-hash-check");

    const fileInput =
        document.getElementById("hash-file-input");


    if (registerButton) {
        registerButton.disabled = isViewer;
    }

    if (checkButton) {
        checkButton.disabled = isViewer;
    }

    if (fileInput) {
        fileInput.disabled = isViewer;
    }


    if (isViewer) {

        if (registerButton) {
            registerButton.title = "Read-only access";
        }

        if (checkButton) {
            checkButton.title = "Read-only access";
        }

        showNotice(
            "You are viewing Hash Management in read-only mode."
        );
    }
}


// ==========================================
// INDEXED DB
// ==========================================

function openFileDatabase() {

    if (databasePromise) {
        return databasePromise;
    }

    databasePromise = new Promise((resolve, reject) => {

        const request = indexedDB.open(
            DB_NAME,
            DB_VERSION
        );


        request.onupgradeneeded = event => {

            const db = event.target.result;

            if (!db.objectStoreNames.contains(STORE_NAME)) {

                db.createObjectStore(STORE_NAME, {
                    keyPath: "resourceId"
                });
            }
        };


        request.onsuccess = () => {
            resolve(request.result);
        };


        request.onerror = () => {
            reject(request.error);
        };
    });

    return databasePromise;
}


// ==========================================
// SAVE FILE LOCALLY
// ==========================================

async function saveFile(resourceId, file) {

    const db = await openFileDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readwrite"
        );

        transaction.objectStore(STORE_NAME).put({

            resourceId,

            fileBlob: file,

            fileName: file.name,

            fileType: file.type,

            fileSize: file.size,

            savedAt: new Date().toISOString()
        });


        transaction.oncomplete = resolve;

        transaction.onerror = () => {
            reject(transaction.error);
        };

        transaction.onabort = () => {
            reject(transaction.error);
        };
    });
}


// ==========================================
// GET LOCALLY STORED FILE
// ==========================================

async function getStoredFile(resourceId) {

    const db = await openFileDatabase();

    return new Promise((resolve, reject) => {

        const transaction = db.transaction(
            STORE_NAME,
            "readonly"
        );

        const request = transaction
            .objectStore(STORE_NAME)
            .get(resourceId);


        request.onsuccess = () => {
            resolve(request.result || null);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}


// ==========================================
// SHA-256 CALCULATION
// ==========================================

async function calculateSHA256(file) {

    if (!window.crypto || !window.crypto.subtle) {

        throw new Error(
            "SHA-256 requires a secure browser context. Open the project using localhost or Live Server."
        );
    }

    const buffer = await file.arrayBuffer();

    const hashBuffer = await window.crypto.subtle.digest(
        HASH_ALGORITHM,
        buffer
    );

    return Array.from(new Uint8Array(hashBuffer))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}


// ==========================================
// RESOURCE HELPERS
// ==========================================

function getResource(id) {

    return resources.find(resource =>
        String(resource.id) === String(id)
    );
}


function getResourceName(resource) {
    return resource.title || "Untitled Resource";
}


function getResourceFormat(resource) {
    return resource.format || "Not specified";
}


// ==========================================
// RESOURCE STATUS
// ==========================================

function getStatus(resource) {

    const originalHash =
        resource.originalHash ||
        resource.checksum;

    if (!originalHash) {
        return "unregistered";
    }

    if (resource.hashStatus === "missing") {
        return "missing";
    }

    if (
        resource.hashStatus === "changed" ||
        resource.integrityStatus === "Needs Review"
    ) {
        return "changed";
    }

    return "verified";
}


function getStatusLabel(status) {

    const labels = {

        verified: "Verified",

        changed: "Changed",

        unregistered: "Not Registered",

        missing: "File Missing"
    };

    return labels[status] || "Unknown";
}


function shortenHash(hash) {

    if (!hash) {
        return "Not available";
    }

    return hash.slice(0, 16) + "...";
}


function formatDate(date) {

    if (!date) {
        return "Not checked";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Not available";
    }

    return parsedDate.toLocaleString();
}


// ==========================================
// STATISTICS
// ==========================================

function updateStatistics() {

    const verified = resources.filter(
        resource => getStatus(resource) === "verified"
    ).length;

    const changed = resources.filter(
        resource => getStatus(resource) === "changed"
    ).length;

    const unregistered = resources.filter(
        resource => getStatus(resource) === "unregistered"
    ).length;


    document.getElementById("hash-total").textContent =
        resources.length;

    document.getElementById("hash-verified").textContent =
        verified;

    document.getElementById("hash-changed").textContent =
        changed;

    document.getElementById("hash-unregistered").textContent =
        unregistered;
}


// ==========================================
// RENDER RESOURCE TABLE
// ==========================================

function renderResources() {

    const tbody =
        document.getElementById("hash-table-body");

    const empty =
        document.getElementById("hash-empty");

    if (!tbody || !empty) {
        return;
    }


    const search =
        document.getElementById("hash-search")
            .value.toLowerCase();

    const filter =
        document.getElementById("hash-filter").value;


    tbody.innerHTML = "";


    const filteredResources = resources.filter(resource => {

        const matchesSearch =

            getResourceName(resource)
                .toLowerCase()
                .includes(search) ||

            getResourceFormat(resource)
                .toLowerCase()
                .includes(search);


        const matchesFilter =
            filter === "all" ||
            getStatus(resource) === filter;


        return matchesSearch && matchesFilter;
    });


    empty.hidden = filteredResources.length > 0;


    filteredResources.forEach(resource => {

        const status = getStatus(resource);

        const row = document.createElement("tr");


        const values = [

            getResourceName(resource),

            getResourceFormat(resource),

            shortenHash(resource.originalHash),

            shortenHash(resource.latestHash),

            getStatusLabel(status),

            formatDate(resource.hashLastChecked)
        ];


        values.forEach((value, index) => {

            const cell = document.createElement("td");


            if (index === 0) {

                const button = document.createElement("button");

                button.type = "button";

                button.className = "hash-select-btn";

                button.textContent = value;

                button.addEventListener("click", () => {
                    selectResource(resource.id);
                });

                cell.appendChild(button);

            } else if (index === 4) {

                const badge = document.createElement("span");

                badge.className = `hash-status ${status}`;

                badge.textContent = value;

                cell.appendChild(badge);

            } else if (index === 2 || index === 3) {

                const code = document.createElement("code");

                code.textContent = value;

                cell.appendChild(code);

            } else {

                cell.textContent = value;
            }


            row.appendChild(cell);
        });


        tbody.appendChild(row);
    });


    updateStatistics();
}


// ==========================================
// RESOURCE DROPDOWN
// ==========================================

function renderResourceSelect() {

    const select =
        document.getElementById("hash-resource-select");

    if (!select) {
        return;
    }


    select.innerHTML =
        '<option value="">Choose a resource</option>';


    resources.forEach(resource => {

        const option = document.createElement("option");

        option.value = resource.id;

        option.textContent = getResourceName(resource);

        select.appendChild(option);
    });


    if (selectedResourceId !== null) {

        const resourceExists = resources.some(resource =>
            String(resource.id) === String(selectedResourceId)
        );

        if (resourceExists) {
            select.value = selectedResourceId;
        } else {
            selectedResourceId = null;
        }
    }
}


// ==========================================
// SELECT RESOURCE
// ==========================================

function selectResource(id) {

    selectedResourceId = id;

    document.getElementById("hash-resource-select").value = id;

    updateComparison();


    document.getElementById("comparison-original")
        .scrollIntoView({
            behavior: "smooth",
            block: "center"
        });
}


// ==========================================
// HASH COMPARISON
// ==========================================

function updateComparison() {

    const resource = getResource(selectedResourceId);

    const original =
        document.getElementById("comparison-original");

    const latest =
        document.getElementById("comparison-latest");

    const result =
        document.getElementById("comparison-result");


    if (!resource) {

        original.textContent = "Not available";

        latest.textContent = "Not available";

        result.textContent =
            "Select a resource to view its comparison.";

        result.className = "hash-comparison-result";

        return;
    }


    original.textContent =
        resource.originalHash || "Not registered";

    latest.textContent =
        resource.latestHash || "Not calculated";


    const status = getStatus(resource);


    if (status === "verified") {

        result.textContent =
            "Verified: The latest hash matches the original hash.";

        result.className =
            "hash-comparison-result success";

    } else if (status === "changed") {

        result.textContent =
            "Warning: The latest hash differs from the original hash.";

        result.className =
            "hash-comparison-result error";

    } else if (status === "missing") {

        result.textContent =
            "The original file could not be found in local storage.";

        result.className =
            "hash-comparison-result error";

    } else {

        result.textContent =
            "No original hash has been registered for this resource.";

        result.className =
            "hash-comparison-result";
    }
}


// ==========================================
// REGISTER ORIGINAL HASH
// ==========================================

async function registerOriginalHash() {

    if (window.currentAdminRole !== "admin") {
        showNotice("You do not have permission to register hashes.");
        return;
    }


    const resourceId =
        document.getElementById("hash-resource-select").value;

    const fileInput =
        document.getElementById("hash-file-input");

    const file = fileInput.files[0];

    const message =
        document.getElementById("hash-register-message");

    const button =
        document.getElementById("register-hash");


    message.textContent = "";

    message.className = "hash-message";


    if (!resourceId) {

        showMessage(
            message,
            "Please select a resource.",
            "error"
        );

        return;
    }


    if (!file) {

        showMessage(
            message,
            "Please choose a file first.",
            "error"
        );

        return;
    }


    const resource = getResource(resourceId);


    if (!resource) {

        showMessage(
            message,
            "Resource not found.",
            "error"
        );

        return;
    }


    if (resource.originalHash || resource.checksum) {

        showMessage(
            message,
            "An original hash already exists. Registering a new baseline requires a separate decision.",
            "error"
        );

        return;
    }


    button.disabled = true;

    button.textContent = "Calculating...";


    try {

        const hash = await calculateSHA256(file);

        const currentDate = new Date().toISOString();


        // Save the actual file in local IndexedDB.
        await saveFile(resource.id, file);


        // Update the resource hash information.
        resource.originalHash = hash;

        resource.latestHash = hash;

        resource.hashAlgorithm = HASH_ALGORITHM;

        resource.hashCreatedAt = currentDate;

        resource.hashLastChecked = currentDate;

        resource.hashStatus = "verified";


        // Keep compatibility with Preservation Monitoring.
        resource.checksum = hash;

        resource.checksumAlgorithm = HASH_ALGORITHM;

        resource.checksumCreatedAt = currentDate;

        resource.latestChecksum = hash;

        resource.lastIntegrityCheck = currentDate;

        resource.integrityStatus = "Verified";

        resource.preservationStatus = "Verified";

        resource.fileName = file.name;


        // Save checksum information in Supabase.
        await saveChecksumRecord(resource);


        // Save registration event in Supabase.
        await addHistoryEntry(
            resource,
            hash,
            "verified",
            "registration"
        );


        fileInput.value = "";


        showMessage(
            message,
            "Original SHA-256 hash registered successfully.",
            "success"
        );


        // Record registration in the Activity Log.
        await logHashActivity(
            "Original Hash Registered",
            getResourceName(resource),
            `Original SHA-256 hash registered successfully. File: ${file.name}`,
            "Success"
        );


        showNotice(
            "Original hash saved successfully."
        );

        renderEverything();

        updateComparison();


    } catch (error) {

        console.error(
            "Unable to register original hash:",
            error
        );

        await logHashActivity(
            "Original Hash Registration",
            getResourceName(resource),
            error.message || "Hash registration failed.",
            "Failed"
        );

        showMessage(
            message,
            error.message || "Unable to register the original hash.",
            "error"
        );

    } finally {

        button.disabled = false;

        button.textContent = "Register Original Hash";
    }
}


// ==========================================
// ADD HISTORY ENTRY TO SUPABASE
// ==========================================

async function addHistoryEntry(
    resource,
    calculatedHash,
    result,
    checkType
) {

    const historyRecord = {

        resource_id: resource.id,

        action: checkType,

        result,

        checksum: calculatedHash || null,

        checked_at: new Date().toISOString()
    };


    const { data, error } = await supabaseClient
        .from("preservation_history")
        .insert(historyRecord)
        .select()
        .single();


    if (error) {

        console.error(
            "Unable to save hash history:",
            error
        );

        throw error;
    }


    const entry = {

        id: data.id,

        resourceId: resource.id,

        resourceTitle: getResourceName(resource),

        originalHash: resource.originalHash || "",

        calculatedHash: calculatedHash || "",

        result,

        checkType,

        date: data.checked_at
    };


    hashHistory.unshift(entry);

    hashHistory = hashHistory.slice(0, 1000);


    if (!Array.isArray(resource.hashHistory)) {
        resource.hashHistory = [];
    }

    resource.hashHistory.unshift(entry);

    resource.hashHistory =
        resource.hashHistory.slice(0, 100);
}


// ==========================================
// RENDER HISTORY TABLE
// ==========================================

function renderHistory() {

    const tbody =
        document.getElementById("hash-history-body");

    const empty =
        document.getElementById("hash-history-empty");

    if (!tbody || !empty) {
        return;
    }


    tbody.innerHTML = "";

    empty.hidden = hashHistory.length > 0;


    hashHistory.forEach(entry => {

        const row = document.createElement("tr");


        const checkTypeLabel =
            entry.checkType === "scheduled"
                ? "Weekly"
                : entry.checkType === "manual"
                    ? "Manual"
                    : entry.checkType === "registration"
                        ? "Registration"
                        : entry.checkType;


        const values = [

            formatDate(entry.date),

            entry.resourceTitle,

            shortenHash(entry.originalHash),

            shortenHash(entry.calculatedHash),

            getStatusLabel(entry.result),

            checkTypeLabel
        ];


        values.forEach((value, index) => {

            const cell = document.createElement("td");


            if (index === 4) {

                const badge = document.createElement("span");

                badge.className =
                    `hash-status ${entry.result}`;

                badge.textContent = value;

                cell.appendChild(badge);

            } else if (index === 2 || index === 3) {

                const code = document.createElement("code");

                code.textContent = value;

                cell.appendChild(code);

            } else {

                cell.textContent = value;
            }


            row.appendChild(cell);
        });


        tbody.appendChild(row);
    });
}


// ==========================================
// CHECK ONE RESOURCE
// ==========================================

async function checkOneResource(resource, checkType) {

    if (!resource.originalHash) {
        return "unregistered";
    }


    try {

        const storedRecord =
            await getStoredFile(resource.id);


        // File is missing from local storage.
        if (
            !storedRecord ||
            !(storedRecord.fileBlob || storedRecord.file)
        ) {

            resource.hashStatus = "missing";

            resource.integrityStatus = "Needs Review";

            resource.preservationStatus = "Needs Review";

            resource.hashLastChecked =
                new Date().toISOString();

            resource.lastIntegrityCheck =
                resource.hashLastChecked;


            await saveChecksumRecord(resource);


            await addHistoryEntry(
                resource,
                "",
                "missing",
                checkType
            );


            return "missing";
        }


        // Calculate the current file hash.
        const storedFile =
            storedRecord.fileBlob || storedRecord.file;

        const newHash =
            await calculateSHA256(storedFile);


        const isMatch =
            newHash === resource.originalHash;

        const result =
            isMatch ? "verified" : "changed";


        resource.latestHash = newHash;

        resource.latestChecksum = newHash;

        resource.hashLastChecked =
            new Date().toISOString();

        resource.lastIntegrityCheck =
            resource.hashLastChecked;

        resource.hashStatus = result;


        resource.integrityStatus =
            isMatch ? "Verified" : "Needs Review";

        resource.preservationStatus =
            resource.integrityStatus;


        resource.fileName =
            storedRecord.fileName ||
            resource.fileName ||
            "";


        // Save the latest checksum and status.
        await saveChecksumRecord(resource);


        // Save the check result.
        await addHistoryEntry(
            resource,
            newHash,
            result,
            checkType
        );


        return result;


    } catch (error) {

        console.error(
            "Unable to check resource:",
            getResourceName(resource),
            error
        );

        return "error";
    }
}


// ==========================================
// RUN INTEGRITY CHECK
// ==========================================

async function runIntegrityCheck(checkType = "manual") {

    if (window.currentAdminRole !== "admin") {

        showNotice(
            "You do not have permission to run integrity checks."
        );

        return;
    }


    const button =
        document.getElementById("run-hash-check");

    if (!button) {
        return;
    }


    button.disabled = true;

    button.textContent = "Checking...";


    let checked = 0;

    let verified = 0;

    let changed = 0;

    let missing = 0;

    let errors = 0;


    try {

        const registeredResources = resources.filter(
            resource => resource.originalHash
        );


        if (registeredResources.length === 0) {

            showNotice(
                "No registered resources are available for checking."
            );

            return;
        }


        for (const resource of registeredResources) {

            const result =
                await checkOneResource(resource, checkType);

            const resourceName = getResourceName(resource);

            const checkLabel =
                checkType === "scheduled"
                    ? "Scheduled Integrity Check"
                    : "Manual Integrity Check";


            if (result === "verified") {

                verified++;

                await logHashActivity(
                    checkLabel,
                    resourceName,
                    "Integrity check completed successfully. The calculated SHA-256 hash matches the original hash.",
                    "Success"
                );

            } else if (result === "changed") {

                changed++;

                await logHashActivity(
                    checkLabel,
                    resourceName,
                    "Integrity check detected a hash mismatch. The resource requires review.",
                    "Success"
                );

            } else if (result === "missing") {

                missing++;

                await logHashActivity(
                    checkLabel,
                    resourceName,
                    "Integrity check detected that the original file is missing from local storage.",
                    "Success"
                );

            } else if (result === "error") {

                errors++;

                await logHashActivity(
                    checkLabel,
                    resourceName,
                    "Integrity check failed. Please review the error in the browser console.",
                    "Failed"
                );
            }


            if (
                result === "verified" ||
                result === "changed" ||
                result === "missing"
            ) {
                checked++;
            }
        }


        // Record one summary entry after the complete check.
        await logHashActivity(
            checkType === "scheduled"
                ? "Scheduled Hash Check Completed"
                : "Manual Hash Check Completed",
            "Hash Management",
            `Checked: ${checked} | Verified: ${verified} | Changed: ${changed} | Missing: ${missing} | Errors: ${errors}`,
            errors > 0 ? "Failed" : "Success"
        );


        renderEverything();

        updateComparison();


        showNotice(
            `Check completed. Checked: ${checked} | Verified: ${verified} | Changed: ${changed} | Missing: ${missing} | Errors: ${errors}`
        );


    } catch (error) {

        console.error(
            "Integrity check failed:",
            error
        );

        await logHashActivity(
            "Integrity Check Failed",
            "Hash Management",
            error.message || "The integrity check could not be completed.",
            "Failed"
        );

        showNotice(
            "The integrity check could not be completed."
        );

    } finally {

        button.disabled = false;

        button.textContent = "Run Integrity Check";

        updateScheduleDisplay();
    }
}


// ==========================================
// WEEKLY SCHEDULE
// ==========================================

function getLastScheduledCheck() {

    return hashHistory.find(
        entry => entry.checkType === "scheduled"
    ) || null;
}


// ==========================================
// CHECK IF WEEKLY CHECK IS DUE
// ==========================================

async function runScheduledCheckIfDue() {

    if (window.currentAdminRole !== "admin") {
        return;
    }


    const lastEntry = getLastScheduledCheck();


    if (!lastEntry) {

        updateScheduleDisplay();

        return;
    }


    const lastTime =
        new Date(lastEntry.date).getTime();


    if (!Number.isFinite(lastTime)) {

        updateScheduleDisplay();

        return;
    }


    const timePassed =
        Date.now() - lastTime;


    if (timePassed >= CHECK_INTERVAL) {

        showNotice(
            "A weekly integrity check is due. Starting now."
        );

        await runIntegrityCheck("scheduled");

    } else {

        updateScheduleDisplay();
    }
}


// ==========================================
// UPDATE SCHEDULE DISPLAY
// ==========================================

function updateScheduleDisplay() {

    const lastElement =
        document.getElementById("hash-last-scheduled");

    const nextElement =
        document.getElementById("hash-next-check");

    if (!lastElement || !nextElement) {
        return;
    }


    const lastEntry = getLastScheduledCheck();


    if (!lastEntry) {

        lastElement.textContent =
            "Last scheduled check: Not performed";

        nextElement.textContent =
            "Next check: Pending first scheduled check";

        return;
    }


    const lastDate =
        new Date(lastEntry.date);

    if (Number.isNaN(lastDate.getTime())) {

        lastElement.textContent =
            "Last scheduled check: Not available";

        nextElement.textContent =
            "Next check: Not available";

        return;
    }


    const nextDate = new Date(
        lastDate.getTime() + CHECK_INTERVAL
    );


    lastElement.textContent =
        `Last scheduled check: ${formatDate(lastEntry.date)}`;


    if (Date.now() >= nextDate.getTime()) {

        nextElement.textContent =
            "Next check: Due now";

    } else {

        nextElement.textContent =
            `Next check: ${formatDate(nextDate)}`;
    }
}


// ==========================================
// EXPORT CSV REPORT
// ==========================================

function exportReport() {

    const rows = [

        [
            "Date",
            "Resource",
            "Original SHA-256",
            "Calculated SHA-256",
            "Result",
            "Check Type"
        ]
    ];


    hashHistory.forEach(entry => {

        rows.push([

            entry.date,

            entry.resourceTitle,

            entry.originalHash,

            entry.calculatedHash,

            getStatusLabel(entry.result),

            entry.checkType
        ]);
    });


    const csv = rows.map(row =>

        row.map(value => {

            const safeValue =
                String(value ?? "").replace(/"/g, '""');

            return `"${safeValue}"`;

        }).join(",")

    ).join("\n");


    const blob = new Blob(

        ["\uFEFF" + csv],

        { type: "text/csv;charset=utf-8;" }
    );


    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");


    link.href = url;

    link.download =
        `Future-Memory-Hash-Report-${new Date()
            .toISOString()
            .slice(0, 10)}.csv`;


    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);


    showNotice(
        "Hash report exported successfully."
    );
}


// ==========================================
// MESSAGES
// ==========================================

function showMessage(element, message, type) {

    if (!element) {
        return;
    }

    element.textContent = message;

    element.className =
        `hash-message ${type}`;
}


function showNotice(message) {

    const notice =
        document.getElementById("hash-notice");

    if (!notice) {
        return;
    }


    notice.textContent = message;

    notice.classList.add("show");


    clearTimeout(showNotice.timeout);


    showNotice.timeout = setTimeout(() => {

        notice.classList.remove("show");

    }, 6000);
}


// ==========================================
// RENDER EVERYTHING
// ==========================================

function renderEverything() {

    renderResources();

    renderResourceSelect();

    renderHistory();

    updateStatistics();

    updateComparison();

    updateScheduleDisplay();
}
