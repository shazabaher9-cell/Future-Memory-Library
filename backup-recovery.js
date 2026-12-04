"use strict";

const RESOURCE_KEY = "futureMemoryLibraryResources";
const HASH_HISTORY_KEY = "futureMemoryLibraryHashHistory";
const PRESERVATION_HISTORY_KEY = "futureMemoryLibraryPreservationHistory";
const SCHEDULE_KEY = "futureMemoryLibraryLastScheduledCheck";
const BACKUP_HISTORY_KEY = "futureMemoryLibraryBackupHistory";

const DB_NAME = "futureMemoryLibraryFiles";
const DB_VERSION = 1;
const STORE_NAME = "resourceFiles";

const BACKUP_FORMAT = "FML_BACKUP";
const BACKUP_VERSION = 1;

let resources = [];
let backupHistory = [];
let databasePromise = null;


document.addEventListener("DOMContentLoaded", () => {
    loadData();
    bindEvents();
    updateOverview();
    renderBackupHistory();
    updateLocationStatus();
});


function loadData() {
    resources = readJSON(RESOURCE_KEY, []);
    backupHistory = readJSON(BACKUP_HISTORY_KEY, []);
}


function readJSON(key, fallback) {
    try {
        const value = JSON.parse(localStorage.getItem(key) || "null");
        return value === null ? fallback : value;
    } catch (error) {
        console.error("Unable to read:", key, error);
        return fallback;
    }
}


function bindEvents() {
    const createButton = document.getElementById("create-backup");
    const restoreButton = document.getElementById("restore-backup");

    if (createButton) {
        createButton.addEventListener("click", createBackup);
    }

    if (restoreButton) {
        restoreButton.addEventListener("click", restoreBackup);
    }
}

function openDatabase() {
    if (databasePromise) {
        return databasePromise;
    }

    databasePromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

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

        request.onblocked = () => {
            reject(new Error("File storage is currently blocked."));
        };
    });

    return databasePromise;
}


async function getAllStoredFiles() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readonly");
        const request = transaction.objectStore(STORE_NAME).getAll();

        request.onsuccess = () => {
            resolve(request.result || []);
        };

        request.onerror = () => {
            reject(request.error);
        };
    });
}

async function blobToBase64(blob) {
    const buffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    let binary = "";
    const chunkSize = 0x8000;

    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(
            ...bytes.subarray(i, i + chunkSize)
        );
    }

    return btoa(binary);
}


function base64ToBlob(base64, type) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return new Blob([bytes], {
        type: type || "application/octet-stream"
    });
}

async function createBackup() {
    const button = document.getElementById("create-backup");
    showMessage("backup-create-message", "");

    if (button) {
        button.disabled = true;
        button.textContent = "Creating Backup...";
    }

    try {
        loadData();

        const storedFiles = await getAllStoredFiles();
        const backupFiles = [];

        for (const record of storedFiles) {
            const fileBlob = record.fileBlob || record.file;

            if (!(fileBlob instanceof Blob)) {
                continue;
            }

            backupFiles.push({
                resourceId: record.resourceId,
                fileName: record.fileName || "stored-file",
                fileType: record.fileType || fileBlob.type,
                fileSize: record.fileSize || fileBlob.size,
                savedAt: record.savedAt || null,
                data: await blobToBase64(fileBlob)
            });
        }

        const backupData = {
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            createdAt: new Date().toISOString(),

            resources: resources,

            files: backupFiles,

            hashHistory: readJSON(HASH_HISTORY_KEY, []),

            preservationHistory: readJSON(
                PRESERVATION_HISTORY_KEY,
                []
            ),

            lastScheduledCheck: localStorage.getItem(SCHEDULE_KEY)
        };

        const json = JSON.stringify(backupData, null, 2);

        const blob = new Blob([json], {
            type: "application/json"
        });

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        const date = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

        link.href = url;
        link.download = `FML-Backup-${date}.json`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);

        addBackupHistory({
            date: backupData.createdAt,
            resources: resources.length,
            files: backupFiles.length,
            size: formatSize(blob.size),
            status: "Successful",
            operation: "Backup"
        });

        showMessage(
            "backup-create-message",
            "Backup created and downloaded successfully.",
            "success"
        );

        updateOverview();
        renderBackupHistory();

    } catch (error) {
        console.error("Backup error:", error);

        showMessage(
            "backup-create-message",
            error.message || "Unable to create backup.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Create Backup";
        }
    }
}

async function restoreBackup() {
    const fileInput = document.getElementById("restore-backup-file");
    const button = document.getElementById("restore-backup");
    const file = fileInput?.files[0];

    showMessage("backup-restore-message", "");

    if (!file) {
        showMessage(
            "backup-restore-message",
            "Please select a backup file first.",
            "error"
        );
        return;
    }

    if (!confirm(
        "Restoring this backup will replace the current library data. Make sure you have downloaded a backup of your current data first. Continue?"
    )) {
        return;
    }

    if (button) {
        button.disabled = true;
        button.textContent = "Restoring...";
    }

    try {
        const text = await file.text();
        const backupData = JSON.parse(text);

        validateBackup(backupData);

        await restoreFiles(backupData.files);

        localStorage.setItem(
            RESOURCE_KEY,
            JSON.stringify(backupData.resources)
        );

        localStorage.setItem(
            HASH_HISTORY_KEY,
            JSON.stringify(backupData.hashHistory || [])
        );
        localStorage.setItem(
            PRESERVATION_HISTORY_KEY,
            JSON.stringify(backupData.preservationHistory || [])
        );

        if (backupData.lastScheduledCheck) {
            localStorage.setItem(
                SCHEDULE_KEY,
                backupData.lastScheduledCheck
            );
        } else {
            localStorage.removeItem(SCHEDULE_KEY);
        }

        resources = backupData.resources;

        addBackupHistory({
            date: new Date().toISOString(),
            resources: backupData.resources.length,
            files: backupData.files.length,
            size: formatSize(file.size),
            status: "Successful",
            operation: "Restore"
        });

        fileInput.value = "";

        showMessage(
            "backup-restore-message",
            "Backup restored successfully. Reloading the page...",
            "success"
        );

        updateOverview();
        renderBackupHistory();

        setTimeout(() => {
            window.location.reload();
        }, 1200);

    } catch (error) {
        console.error("Restore error:", error);

        showMessage(
            "backup-restore-message",
            error.message || "Unable to restore this backup.",
            "error"
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Restore Backup";
        }
    }
}


function validateBackup(data) {
    if (!data || data.format !== BACKUP_FORMAT) {
        throw new Error("This is not a valid Future Memory Library backup.");
    }

    if (data.version !== BACKUP_VERSION) {
        throw new Error("This backup version is not supported.");
    }

    if (!Array.isArray(data.resources) || !Array.isArray(data.files)) {
        throw new Error("Backup data is incomplete.");
    }

    for (const file of data.files) {
        if (
            !file.resourceId ||
            typeof file.data !== "string"
        ) {
            throw new Error("A backup file record is invalid.");
        }
    }
}


async function restoreFiles(files) {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

        store.clear();

        for (const file of files) {
            const blob = base64ToBlob(
                file.data,
                file.fileType
            );

            store.put({
                resourceId: file.resourceId,
                fileBlob: blob,
                fileName: file.fileName,
                fileType: file.fileType,
                fileSize: file.fileSize,
                savedAt: file.savedAt || new Date().toISOString()
            });
        }

        transaction.oncomplete = () => resolve();

        transaction.onerror = () => {
            reject(transaction.error);
        };

        transaction.onabort = () => {
            reject(transaction.error || new Error("File restoration was cancelled."));
        };
    });
}

function addBackupHistory(entry) {
    backupHistory = readJSON(BACKUP_HISTORY_KEY, []);

    backupHistory.unshift({
        id: Date.now().toString(),
        ...entry
    });

    backupHistory = backupHistory.slice(0, 200);

    localStorage.setItem(
        BACKUP_HISTORY_KEY,
        JSON.stringify(backupHistory)
    );
}


function renderBackupHistory() {
    const tbody = document.getElementById("backup-history-body");
    const empty = document.getElementById("backup-history-empty");

    if (!tbody) return;

    backupHistory = readJSON(BACKUP_HISTORY_KEY, []);

    tbody.innerHTML = "";

    if (backupHistory.length === 0) {
        if (empty) empty.style.display = "block";
        return;
    }

    if (empty) empty.style.display = "none";
    backupHistory.forEach(entry => {
        const row = document.createElement("tr");

        const values = [
            formatDate(entry.date),
            entry.resources ?? 0,
            entry.files ?? 0,
            entry.size || "—",
            `${entry.operation || "Backup"} - ${entry.status || "Unknown"}`
        ];

        values.forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        tbody.appendChild(row);
    });
}

function updateOverview() {
    resources = readJSON(RESOURCE_KEY, []);

    const locationCount = document.getElementById("backup-location-count");
    const resourceCount = document.getElementById("backup-resource-count");
    const latestDate = document.getElementById("backup-latest-date");

    if (locationCount) {
        locationCount.textContent = "3";
    }

    if (resourceCount) {
        resourceCount.textContent = resources.length;
    }

    backupHistory = readJSON(BACKUP_HISTORY_KEY, []);

    const latestBackup = backupHistory.find(
        entry => entry.operation === "Backup"
    );

    if (latestDate) {
        latestDate.textContent = latestBackup
            ? new Date(latestBackup.date).toLocaleDateString()
            : "Not yet";
    }
}

function updateLocationStatus() {
    const primaryStatus = document.getElementById("primary-backup-status");
    const localStatus = document.getElementById("local-backup-status");
    const offsiteStatus = document.getElementById("offsite-backup-status");

    if (primaryStatus) {
        primaryStatus.textContent = "Available";
    }

    if (localStatus) {
        const hasBackup = backupHistory.some(
            entry => entry.operation === "Backup"
        );

        localStatus.textContent = hasBackup
            ? "Backup Downloaded"
            : "No Backup Yet";
    }

    if (offsiteStatus) {
        offsiteStatus.textContent = "Not Connected";
    }
}


function showMessage(elementId, message, type = "") {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.className = type;
}


function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleString();
}


function formatSize(bytes) {
    if (!bytes) return "0 Bytes";

    const units = ["Bytes", "KB", "MB", "GB"];

    const index = Math.floor(
        Math.log(bytes) / Math.log(1024)
    );

    return (
        (bytes / Math.pow(1024, index)).toFixed(2) +
        " " +
        units[index]
    );
}
