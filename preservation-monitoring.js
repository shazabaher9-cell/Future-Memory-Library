const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";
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

async function loadResources() {
    try {
        // Load resources, checksums, and preservation history
        const [resourcesResult, checksumsResult, historyResult] =
            await Promise.all([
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

        if (resourcesResult.error) throw resourcesResult.error;
        if (checksumsResult.error) throw checksumsResult.error;
        if (historyResult.error) throw historyResult.error;

        // Match checksum records with their resources
        const checksumsMap = new Map(
            checksumsResult.data.map(item => [
                String(item.resource_id),
                item
            ])
        );

        // Group history records by resource
        const historyMap = new Map();

        historyResult.data.forEach(entry => {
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

        // Combine the three tables
        return resourcesResult.data.map(resource => {
            const checksumRecord = checksumsMap.get(String(resource.id));

            return {
                ...resource,

                checksum: checksumRecord?.checksum || "",
                checksumAlgorithm: checksumRecord?.algorithm || "SHA-256",
                checksumCreatedAt: checksumRecord?.checksum_created_at || null,
                lastIntegrityCheck: checksumRecord?.last_checked_at || null,
                integrityStatus: checksumRecord?.integrity_status || "Not Checked",
                preservationStatus: checksumRecord?.integrity_status || "Not Checked",
                fileName: checksumRecord?.file_name || "",
                latestChecksum: checksumRecord?.latest_checksum || "",

                preservationHistory: historyMap.get(String(resource.id)) || []
            };
        });

    } catch (error) {
        console.error("Could not load preservation data:", error);

        setMessage(
            "Could not load preservation data from Supabase. Please check your connection and admin access.",
            "error"
        );

        return [];
    }
}

// Temporary: existing save function stays until we migrate saving to Supabase
function saveResources() {
    localStorage.setItem(
        RESOURCE_STORAGE_KEY,
        JSON.stringify(resources)
    );
}

function getIntegrityStatus(resource) {
    if (resource.integrityStatus === "Verified" || resource.preservationStatus === "Verified") {
        return "Verified";
    }

    if (resource.integrityStatus === "Needs Review" || resource.preservationStatus === "Needs Review") {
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
    document.getElementById("pres-total").textContent = resources.length;

    document.getElementById("pres-verified").textContent =
        resources.filter(resource => getIntegrityStatus(resource) === "Verified").length;

    document.getElementById("pres-review").textContent =
        resources.filter(resource => getIntegrityStatus(resource) === "Needs Review").length;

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

        badge.className = `preservation-status ${getStatusClass(status)}`;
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

    const resource = resources.find(item => item.id === selectedResourceId);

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

function setMessage(message, type) {
    messageElement.textContent = message;
    messageElement.className = `preservation-message ${type || ""}.trim()`;
}



function openFileDatabase() {
    return new Promise((resolve, reject) => {
        if (!("indexedDB" in window)) {
            reject(new Error("This browser does not support IndexedDB."));
            return;
        }

        const request = indexedDB.open(FILE_DB_NAME, FILE_DB_VERSION);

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
            reject(request.error || new Error("Could not open file storage."));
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

    const hashBuffer = await crypto.subtle.digest(
        "SHA-256",
        fileBuffer
    );

    return Array.from(new Uint8Array(hashBuffer))
        .map(byte => byte.toString(16).padStart(2, "0"))
        .join("");
}


function addHistoryEntry(resource, action, result, checksum) {
    if (!Array.isArray(resource.preservationHistory)) {
        resource.preservationHistory = [];
    }

    resource.preservationHistory.unshift({
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random()}`,

        date: new Date().toISOString(),
        action,
        result,
        checksum: checksum || ""
    });

    const allHistory = resources.flatMap(item =>
        (item.preservationHistory || []).map(entry => ({
            ...entry,
            resourceTitle: item.title || "Untitled Resource"
        }))
    );

    localStorage.setItem(
        "futureMemoryLibraryPreservationHistory",
        JSON.stringify(allHistory)
    );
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
        item => item.id === selectedResourceId
    );

    if (!resource || !selectedFile) return;

    createButton.disabled = true;
    verifyButton.disabled = true;

    setMessage("Calculating SHA-256 checksum...", "info");

    try {
        const checksum = await calculateSHA256(selectedFile);

        resource.checksum = checksum;
        resource.checksumAlgorithm = "SHA-256";
        resource.checksumCreatedAt = new Date().toISOString();
        resource.lastIntegrityCheck = new Date().toISOString();
        resource.integrityStatus = "Verified";
        resource.preservationStatus = "Verified";
        resource.fileName = selectedFile.name;

        await saveFileForResource(resource.id, selectedFile);

        addHistoryEntry(
            resource,
            "Initial Checksum Created",
            "Baseline Created",
            checksum
        );

        saveResources();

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
        console.error(error);

        setMessage(
            error.message || "The checksum could not be created.",
            "error"
        );

        createButton.disabled = false;
        verifyButton.disabled = !resource.checksum;
    }
}


async function verifyIntegrity() {
    const resource = resources.find(
        item => item.id === selectedResourceId
    );

    if (!resource || !resource.checksum) return;

    verifyButton.disabled = true;
    createButton.disabled = true;

    setMessage("Verifying file integrity...", "info");

    try {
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

        resource.lastIntegrityCheck = new Date().toISOString();
        resource.latestChecksum = newChecksum;

        resource.integrityStatus = isMatch
            ? "Verified"
            : "Needs Review";

        resource.preservationStatus = resource.integrityStatus;

        addHistoryEntry(
            resource,
            "Integrity Verification",
            isMatch ? "Verified" : "Checksum Mismatch",
            newChecksum
        );

        saveResources();

        document.getElementById("pres-current-checksum").textContent =
            newChecksum;

        document.getElementById("pres-selected-status").textContent =
            resource.integrityStatus;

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
        console.error(error);

        setMessage(
            error.message || "Integrity verification failed.",
            "error"
        );

    } finally {
        const currentResource = resources.find(
            item => item.id === selectedResourceId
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
        item => item.id === selectedResourceId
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


createButton.addEventListener(
    "click",
    createInitialChecksum
);

verifyButton.addEventListener(
    "click",
    verifyIntegrity
);

searchInput.addEventListener(
    "input",
    renderResources
);

/* Initial page loading */

async function initializePreservationPage() {
    resources = await loadResources();

    renderResources();
    renderHistory();

    if (resources.length === 0) {
        setMessage(
            "There are no saved resources yet. Add resources from the Digital Resources page first.",
            "info"
        );
    }
}

initializePreservationPage();