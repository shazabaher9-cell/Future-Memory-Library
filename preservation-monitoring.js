
const FILE_DB_NAME = "futureMemoryLibraryFiles";
const FILE_DB_VERSION = 1;
const FILE_STORE_NAME = "resourceFiles";

const tableBody = document.getElementById("preservation-table-body");
const historyBody = document.getElementById("preservation-history-body");
const emptyState = document.getElementById("preservation-empty");
const historyEmptyState = document.getElementById("preservation-history-empty");
const searchInput = document.getElementById("preservation-search");
const fileInput = document.getElementById("pres-file");
const createButton = document.getElementById("pres-create-checksum");
const verifyButton = document.getElementById("pres-verify-checksum");
const messageElement = document.getElementById("preservation-message");

let resources = [];
let selectedResourceId = null;
let selectedFile = null;

function getClient() {
    if (window.supabaseClient) {
        return window.supabaseClient;
    }

    if (typeof supabaseClient !== "undefined") {
        return supabaseClient;
    }

    throw new Error("Supabase client is not available.");
}

async function waitForAdminAccess() {
    if (window.adminAccessReady) {
        await window.adminAccessReady;
    }

    const client = getClient();
    const { data, error } = await client.auth.getUser();

    if (error) throw error;

    if (!data.user) {
        throw new Error("Please log in before using Preservation Monitoring.");
    }

    return client;
}

function requireAdmin() {
    const role = String(window.currentAdminRole || "").toLowerCase();

    if (role !== "admin" && role !== "administrator") {
        throw new Error("Only administrators can perform this action.");
    }
}
async function logPreservationActivity(activity) {
    try {
        if (typeof window.logActivity === "function") {
            await window.logActivity(activity);
        }
    } catch (error) {
        console.error("Activity logging failed:", error);
    }
}

function setMessage(message, type) {
    if (!messageElement) return;

    messageElement.textContent = message;
    messageElement.className =
        `preservation-message ${type || ""}`.trim();
}

async function loadResources() {
    try {
        const client = getClient();

        const [
            resourcesResult,
            checksumsResult,
            historyResult
        ] = await Promise.all([
            client
                .from("resources")
                .select("*")
                .order("id", { ascending: true }),

            client
                .from("preservation_checksums")
                .select("*"),

            client
                .from("preservation_history")
                .select("*")
                .order("checked_at", { ascending: false })
        ]);

        if (resourcesResult.error) throw resourcesResult.error;
        if (checksumsResult.error) throw checksumsResult.error;
        if (historyResult.error) throw historyResult.error;

        const checksumsMap = new Map(
            (checksumsResult.data || []).map(item => [
                String(item.resource_id),
                item
            ])
        );

        const historyMap = new Map();

        (historyResult.data || []).forEach(entry => {
            const resourceId = String(entry.resource_id);

            if (!historyMap.has(resourceId)) {
                historyMap.set(resourceId, []);
            }

            historyMap.get(resourceId).push({
                id: entry.id,
                date: entry.checked_at,
                action: entry.action,
                result: entry.result,
                checksum: entry.checksum || ""
            });
        });

        return (resourcesResult.data || []).map(resource => {
            const checksumRecord = checksumsMap.get(
                String(resource.id)
            );

            return {
                ...resource,

                checksum: checksumRecord?.checksum || "",
                checksumAlgorithm: checksumRecord?.algorithm || "SHA-256",
                checksumCreatedAt:
                    checksumRecord?.checksum_created_at || null,
                lastIntegrityCheck:
                    checksumRecord?.last_checked_at || null,
                integrityStatus:
                    checksumRecord?.integrity_status || "Not Checked",
                preservationStatus:
                    checksumRecord?.integrity_status || "Not Checked",
                fileName: checksumRecord?.file_name || "",
                latestChecksum: checksumRecord?.latest_checksum || "",

                preservationHistory:
                    historyMap.get(String(resource.id)) || []
            };
        });

    } catch (error) {
        console.error("Could not load preservation data:", error);

        setMessage(
            "Could not load preservation data from Supabase. Please check your connection and permissions.",
            "error"
        );

        return [];
    }
}

function getIntegrityStatus(resource) {
    if (
        resource.integrityStatus === "Verified" ||
        resource.preservationStatus === "Verified"
    ) {
        return "Verified";
    }

    if (
        resource.integrityStatus === "Needs Review" ||
        resource.preservationStatus === "Needs Review"
    ) {
        return "Needs Review";
    }

    return "Not Checked";
}

function getStatusClass(status) {
    if (status === "Verified") return "preservation-status-verified";
    if (status === "Needs Review") return "preservation-status-review";
    return "preservation-status-unchecked";
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString();
}

function shortenChecksum(value) {
    if (!value) return "Not created";

    return `${value.slice(0, 12)}...`;
}

function updateOverview() {
    document.getElementById("pres-total").textContent =
        resources.length;

    document.getElementById("pres-verified").textContent =
        resources.filter(
            resource => getIntegrityStatus(resource) === "Verified"
        ).length;

    document.getElementById("pres-review").textContent =
        resources.filter(
            resource => getIntegrityStatus(resource) === "Needs Review"
        ).length;

    document.getElementById("pres-unchecked").textContent =
        resources.filter(resource => !resource.checksum).length;
}

function renderResources() {
    const query = searchInput.value.trim().toLowerCase();

    const filtered = resources.filter(resource => {
        const searchableText = [
            resource.title,
            resource.creator,
            resource.format,
            resource.type
        ].join(" ").toLowerCase();

        return searchableText.includes(query);
    });

    tableBody.innerHTML = "";

    filtered.forEach(resource => {
        const status = getIntegrityStatus(resource);
        const row = document.createElement("tr");

        const titleCell = document.createElement("td");
        const title = document.createElement("strong");

        title.textContent = resource.title || "Untitled Resource";
        titleCell.appendChild(title);

        const formatCell = document.createElement("td");
        formatCell.textContent = resource.format || "—";

        const checksumCell = document.createElement("td");
        checksumCell.textContent = shortenChecksum(resource.checksum);

        const statusCell = document.createElement("td");
        const badge = document.createElement("span");

        badge.className =
            `preservation-status ${getStatusClass(status)}`;

        badge.textContent = status;
        statusCell.appendChild(badge);

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(resource.lastIntegrityCheck);

        const actionCell = document.createElement("td");
        const selectButton = document.createElement("button");

        selectButton.type = "button";
        selectButton.className = "preservation-select-button";
        selectButton.textContent = "Select";

        selectButton.addEventListener("click", () => {
            selectResource(resource.id);
        });

        actionCell.appendChild(selectButton);

        row.append(
            titleCell,
            formatCell,
            checksumCell,
            statusCell,
            dateCell,
            actionCell
        );

        tableBody.appendChild(row);
    });

    emptyState.hidden = filtered.length > 0;

    updateOverview();
}

function selectResource(resourceId) {
    selectedResourceId = resourceId;
    selectedFile = null;

    fileInput.value = "";

    const resource = resources.find(
        item => String(item.id) === String(selectedResourceId)
    );

    if (!resource) return;

    document.getElementById("pres-selected-title").textContent =
        resource.title || "Untitled Resource";

    document.getElementById("pres-selected-creator").textContent =
        resource.creator || "—";

    document.getElementById("pres-selected-format").textContent =
        resource.format || "—";

    document.getElementById("pres-saved-checksum").textContent =
        resource.checksum || "Not available";

    document.getElementById("pres-selected-status").textContent =
        getIntegrityStatus(resource);

    document.getElementById("pres-current-checksum").textContent =
        "No checksum calculated yet";

    createButton.disabled = Boolean(resource.checksum);
    verifyButton.disabled = !resource.checksum;

    setMessage("", "");

    renderHistory();

    document.getElementById("preservation-workspace").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function openFileDatabase() {
    return new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
            reject(new Error("This browser does not support IndexedDB."));
            return;
        }

        const request = indexedDB.open(
            FILE_DB_NAME,
            FILE_DB_VERSION
        );

        request.onupgradeneeded = event => {
            const database = event.target.result;

            if (!database.objectStoreNames.contains(FILE_STORE_NAME)) {
                database.createObjectStore(FILE_STORE_NAME, {
                    keyPath: "resourceId"
                });
            }
        };

        request.onsuccess = () => resolve(request.result);

        request.onerror = () => {
            reject(
                request.error ||
                new Error("Could not open file storage.")
            );
        };
    });
}

async function saveFileForResource(resourceId, file) {
    const database = await openFileDatabase();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction(
            FILE_STORE_NAME,
            "readwrite"
        );

        transaction.objectStore(FILE_STORE_NAME).put({
            resourceId,
            file,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            savedAt: new Date().toISOString()
        });

        transaction.oncomplete = () => {
            database.close();
            resolve();
        };

        transaction.onerror = () => {
            database.close();

            reject(
                transaction.error ||
                new Error("Could not save the file.")
            );
        };

        transaction.onabort = () => {
            database.close();
            reject(new Error("File storage transaction was cancelled."));
        };
    });
}

async function getStoredFile(resourceId) {
    const database = await openFileDatabase();

    return new Promise((resolve, reject) => {
        const transaction = database.transaction(
            FILE_STORE_NAME,
            "readonly"
        );

        const request = transaction
            .objectStore(FILE_STORE_NAME)
            .get(resourceId);

        request.onsuccess = () => {
            database.close();
            resolve(request.result || null);
        };

        request.onerror = () => {
            database.close();

            reject(
                request.error ||
                new Error("Could not retrieve the saved file.")
            );
        };
    });
}

async function calculateSHA256(file) {
    if (!window.crypto || !window.crypto.subtle) {
        throw new Error(
            "SHA-256 requires a secure browser context. Open the project through VS Code Live Server or HTTPS."
        );
    }

    const fileBuffer = await file.arrayBuffer();

    const hashBuffer = await window.crypto.subtle.digest(
        "SHA-256",
        fileBuffer
    );

    return Array.from(new Uint8Array(hashBuffer))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}

async function addHistoryEntry(
    resource,
    action,
    result,
    checksum
) {
    const client = getClient();

    const historyRecord = {
        resource_id: resource.id,
        action,
        result,
        checksum: checksum || "",
        checked_at: new Date().toISOString()
    };

    const { error } = await client
        .from("preservation_history")
        .insert(historyRecord);

    if (error) throw error;

    if (!Array.isArray(resource.preservationHistory)) {
        resource.preservationHistory = [];
    }

    resource.preservationHistory.unshift({
        id: `local-${Date.now()}`,
        date: historyRecord.checked_at,
        action,
        result,
        checksum: checksum || ""
    });
}

function renderHistory() {
    historyBody.innerHTML = "";

    const allHistory = resources.flatMap(resource =>
        (resource.preservationHistory || []).map(entry => ({
            ...entry,
            resourceTitle: resource.title || "Untitled Resource"
        }))
    ).sort((a, b) => new Date(b.date) - new Date(a.date));

    allHistory.forEach(entry => {
        const row = document.createElement("tr");

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(entry.date);

        const titleCell = document.createElement("td");
        titleCell.textContent = entry.resourceTitle;

        const actionCell = document.createElement("td");
        actionCell.textContent = entry.action;

        const resultCell = document.createElement("td");
        const resultBadge = document.createElement("span");

        resultBadge.className =
            `preservation-status ${
                entry.result === "Verified" ||
                entry.result === "Baseline Created"
                    ? "preservation-status-verified"
                    : "preservation-status-review"
            }`;

        resultBadge.textContent = entry.result;
        resultCell.appendChild(resultBadge);

        const checksumCell = document.createElement("td");
        checksumCell.textContent = shortenChecksum(entry.checksum);

        row.append(
            dateCell,
            titleCell,
            actionCell,
            resultCell,
            checksumCell
        );

        historyBody.appendChild(row);
    });

    historyEmptyState.hidden = allHistory.length > 0;
}

async function createInitialChecksum() {
    const resource = resources.find(
        item => String(item.id) === String(selectedResourceId)
    );

    if (!resource || !selectedFile) return;

    createButton.disabled = true;
    verifyButton.disabled = true;

    setMessage("Calculating SHA-256 checksum...", "info");

    try {
        const client = await waitForAdminAccess();
        requireAdmin();
        const checksum = await calculateSHA256(selectedFile);
        const now = new Date().toISOString();

        await saveFileForResource(resource.id, selectedFile);

        const checksumRecord = {
            resource_id: resource.id,
            checksum,
            algorithm: "SHA-256",
            checksum_created_at: now,
            last_checked_at: now,
            integrity_status: "Verified",
            file_name: selectedFile.name,
            latest_checksum: checksum
        };

        const { error: checksumError } = await client
            .from("preservation_checksums")
            .upsert(checksumRecord, {
                onConflict: "resource_id"
            });

        if (checksumError) throw checksumError;

        await addHistoryEntry(
            resource,
            "Initial Checksum Created",
            "Baseline Created",
            checksum
        );

        resource.checksum = checksum;
        resource.checksumAlgorithm = "SHA-256";
        resource.checksumCreatedAt = now;
        resource.lastIntegrityCheck = now;
        resource.integrityStatus = "Verified";
        resource.preservationStatus = "Verified";
        resource.fileName = selectedFile.name;
        resource.latestChecksum = checksum;

        await logPreservationActivity({
            action: "Initial Checksum Created",
            resource: resource.title || "Untitled Resource",
            details: "A SHA-256 baseline checksum was created successfully.",
            status: "Success"
        });

        document.getElementById("pres-saved-checksum").textContent =
            checksum;

        document.getElementById("pres-selected-status").textContent =
            "Verified";

        document.getElementById("pres-current-checksum").textContent =
            checksum;

        setMessage(
            "Initial SHA-256 checksum created and saved successfully.",
            "success"
        );

        renderResources();
        renderHistory();

        createButton.disabled = true;
        verifyButton.disabled = false;

    } catch (error) {
        console.error("Checksum creation failed:", error);

        await logPreservationActivity({
            action: "Initial Checksum Creation Failed",
            resource: resource.title || "Untitled Resource",
            details: error.message || "The checksum could not be created.",
            status: "Failed"
        });

        setMessage(
            error.message || "The checksum could not be created.",
            "error"
        );

        createButton.disabled = Boolean(resource.checksum);
        verifyButton.disabled = !resource.checksum;
    }
}

async function verifyIntegrity() {
    const resource = resources.find(
        item => String(item.id) === String(selectedResourceId)
    );

    if (!resource || !resource.checksum) return;

    verifyButton.disabled = true;
    createButton.disabled = true;

    setMessage("Verifying file integrity...", "info");

    try {
        const client = await waitForAdminAccess();
requireAdmin();
        let fileToCheck = selectedFile;

        if (!fileToCheck) {
            const storedRecord = await getStoredFile(resource.id);

            fileToCheck = storedRecord
                ? storedRecord.file
                : null;
        }

        if (!fileToCheck) {
            throw new Error(
                "No stored file is available. Select the resource file first, then run Verify Integrity."
            );
        }

        const newChecksum = await calculateSHA256(fileToCheck);
        const isMatch = newChecksum === resource.checksum;
        const now = new Date().toISOString();

        const newStatus = isMatch
            ? "Verified"
            : "Needs Review";

        const { error: updateError } = await client
            .from("preservation_checksums")
            .update({
                last_checked_at: now,
                latest_checksum: newChecksum,
                integrity_status: newStatus
            })
            .eq("resource_id", resource.id);

        if (updateError) throw updateError;

        await addHistoryEntry(
            resource,
            "Integrity Verification",
            isMatch ? "Verified" : "Checksum Mismatch",
            newChecksum
        );

        resource.lastIntegrityCheck = now;
        resource.latestChecksum = newChecksum;
        resource.integrityStatus = newStatus;
        resource.preservationStatus = newStatus;

        await logPreservationActivity({
            action: isMatch
                ? "Integrity Verification"
                : "Checksum Mismatch Detected",
            resource: resource.title || "Untitled Resource",
            details: isMatch
                ? "The calculated SHA-256 checksum matches the saved baseline."
                : "The calculated SHA-256 checksum does not match the saved baseline.",
            status: isMatch ? "Success" : "Failed"
        });

        document.getElementById("pres-current-checksum").textContent =
            newChecksum;

        document.getElementById("pres-selected-status").textContent =
            newStatus;

        if (isMatch) {
            setMessage(
                "Verification successful. The new checksum matches the saved baseline.",
                "success"
            );
        } else {
            setMessage(
                "Warning: checksum mismatch. The selected file differs from the original baseline. The saved baseline was not overwritten.",
                "error"
            );
        }

        renderResources();
        renderHistory();

    } catch (error) {
        console.error("Integrity verification failed:", error);

        await logPreservationActivity({
            action: "Integrity Verification Failed",
            resource: resource.title || "Untitled Resource",
            details: error.message || "Integrity verification failed.",
            status: "Failed"
        });

        setMessage(
            error.message || "Integrity verification failed.",
            "error"
        );

    } finally {
        const currentResource = resources.find(
            item => String(item.id) === String(selectedResourceId)
        );

        createButton.disabled =
            !currentResource || Boolean(currentResource.checksum);

        verifyButton.disabled =
            !currentResource || !currentResource.checksum;
    }
}

fileInput.addEventListener("change", event => {
    selectedFile =
        event.target.files && event.target.files[0]
            ? event.target.files[0]
            : null;

    const resource = resources.find(
        item => String(item.id) === String(selectedResourceId)
    );

    if (!resource) {
        setMessage(
            "Select a resource from the table before choosing a file.",
            "error"
        );

        return;
    }

    if (!selectedFile) {
        createButton.disabled = Boolean(resource.checksum);
        verifyButton.disabled = !resource.checksum;
        return;
    }

    createButton.disabled = Boolean(resource.checksum);
    verifyButton.disabled = !resource.checksum;

    setMessage(
        `Selected file: ${selectedFile.name}`,
        "info"
    );
});

createButton.addEventListener("click", createInitialChecksum);
verifyButton.addEventListener("click", verifyIntegrity);
searchInput.addEventListener("input", renderResources);

async function initializePreservationPage() {
    try {
        await waitForAdminAccess();

        resources = await loadResources();

        renderResources();
        renderHistory();

        if (resources.length === 0) {
            setMessage(
                "There are no saved resources yet. Add resources from the Digital Resources page first.",
                "info"
            );
        }
    } catch (error) {
        console.error("Preservation page initialization failed:", error);

        setMessage(
            error.message || "Could not initialize Preservation Monitoring.",
            "error"
        );
    }
}

initializePreservationPage();
