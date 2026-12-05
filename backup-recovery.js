
"use strict";

// ==========================================
// FUTURE MEMORY LIBRARY
// BACKUP & RECOVERY - SUPABASE VERSION
// ==========================================

const BACKUP_BUCKET = "library-backups";
const BACKUP_FORMAT = "FML_BACKUP";
const BACKUP_VERSION = 2;

const DB_NAME = "futureMemoryLibraryFiles";
const DB_VERSION = 1;
const STORE_NAME = "resourceFiles";

const TABLES = {
    resources: "resources",
    hashRecords: "hash_records",
    hashHistory: "hash_history",
    preservationChecksums: "preservation_checksums",
    preservationHistory: "preservation_history",
    backupHistory: "backup_history"
};

let resources = [];
let backupHistory = [];
let databasePromise = null;
let currentRole = null;


// ==========================================
// INITIALIZATION
// ==========================================

document.addEventListener("DOMContentLoaded", async () => {
    bindEvents();

    try {
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        currentRole = window.currentAdminRole;

        if (!currentRole) {
            window.location.href = "admin-login.html";
            return;
        }

        await loadData();
        applyRolePermissions();
        updateOverview();
        renderBackupHistory();
        updateLocationStatus();

    } catch (error) {
        console.error("Backup initialization error:", error);

        showMessage(
            "backup-create-message",
            error.message || "Unable to load backup data.",
            "error"
        );
    }
});


// ==========================================
// EVENTS
// ==========================================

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


function applyRolePermissions() {
    const isAdmin = currentRole === "admin";

    const createButton = document.getElementById("create-backup");
    const restoreButton = document.getElementById("restore-backup");
    const fileInput = document.getElementById("restore-backup-file");

    if (createButton) {
        createButton.disabled = !isAdmin;
    }

    if (restoreButton) {
        restoreButton.disabled = !isAdmin;
    }

    if (fileInput) {
        fileInput.disabled = !isAdmin;
    }

    if (!isAdmin) {
        showMessage(
            "backup-create-message",
            "Viewer access: backup operations are read-only.",
            "info"
        );
    }
}


// ==========================================
// SUPABASE DATA
// ==========================================

async function fetchTable(tableName) {
    const { data, error } = await supabaseClient
        .from(tableName)
        .select("*");

    if (error) {
        throw new Error(
            `Unable to load ${tableName}: ${error.message}`
        );
    }

    return data || [];
}


async function loadData() {
    const results = await Promise.all([
        fetchTable(TABLES.resources),
        fetchTable(TABLES.backupHistory)
    ]);

    resources = results[0];
    backupHistory = results[1];

    backupHistory.sort((a, b) => {
        return new Date(b.created_at) - new Date(a.created_at);
    });
}


// ==========================================
// OPTIONAL DATA TABLES
// ==========================================

async function fetchBackupData() {
    const tableNames = [
        TABLES.hashRecords,
        TABLES.hashHistory,
        TABLES.preservationChecksums,
        TABLES.preservationHistory
    ];

    const results = await Promise.all(
        tableNames.map(tableName => fetchTable(tableName))
    );

    return {
        hashRecords: results[0],
        hashHistory: results[1],
        preservationChecksums: results[2],
        preservationHistory: results[3]
    };
}


// ==========================================
// INDEXED DB FILE STORAGE
// ==========================================

function openDatabase() {
    if (databasePromise) {
        return databasePromise;
    }

    databasePromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) {
            reject(new Error("IndexedDB is not supported in this browser."));
            return;
        }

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
            reject(new Error("Local file storage is currently blocked."));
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


// ==========================================
// PREPARE BACKUP FILES
// ==========================================

async function prepareFilesForBackup() {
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

    return backupFiles;
}


// ==========================================
// CREATE BACKUP
// ==========================================

async function createBackup() {
    if (currentRole !== "admin") {
        showMessage(
            "backup-create-message",
            "Only administrators can create backups.",
            "error"
        );
        return;
    }

    const button = document.getElementById("create-backup");

    showMessage("backup-create-message", "");

    setButtonLoading(button, "Creating Backup...");

    try {
        await loadData();

        const backupTables = await fetchBackupData();
        const backupFiles = await prepareFilesForBackup();

        const userResult = await supabaseClient.auth.getUser();

        if (userResult.error || !userResult.data.user) {
            throw new Error("Unable to identify the current administrator.");
        }

        const backupData = {
            format: BACKUP_FORMAT,
            version: BACKUP_VERSION,
            createdAt: new Date().toISOString(),

            resources: resources,

            hashRecords: backupTables.hashRecords,
            hashHistory: backupTables.hashHistory,

            preservationChecksums: backupTables.preservationChecksums,
            preservationHistory: backupTables.preservationHistory,

            files: backupFiles
        };

        const json = JSON.stringify(backupData, null, 2);

        const blob = new Blob([json], {
            type: "application/json"
        });

        const date = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

        const fileName = `FML-Backup-${date}.json`;

        const storagePath = `${userResult.data.user.id}/${fileName}`;

        // Upload backup to private Supabase Storage
        const { error: uploadError } = await supabaseClient
            .storage
            .from(BACKUP_BUCKET)
            .upload(storagePath, blob, {
                contentType: "application/json",
                upsert: false
            });

        if (uploadError) {
            throw new Error(
                `Backup upload failed: ${uploadError.message}`
            );
        }

        // Save backup operation in Supabase
        const historyRecord = {
            operation: "Backup",
            file_name: fileName,
            resources_count: resources.length,
            files_count: backupFiles.length,
            backup_size_bytes: blob.size,
            status: "Successful",
            storage_path: storagePath,
            created_by: userResult.data.user.id
        };

        const { error: historyError } = await supabaseClient
            .from(TABLES.backupHistory)
            .insert(historyRecord);

        if (historyError) {
            throw new Error(
                "Backup was uploaded, but its history could not be saved: " +
                historyError.message
            );
        }

        // Also download a local copy
        downloadBlob(blob, fileName);

        await loadData();

        updateOverview();
        renderBackupHistory();
        updateLocationStatus();

        showMessage(
            "backup-create-message",
            "Backup created, uploaded to Supabase, and downloaded successfully.",
            "success"
        );

    } catch (error) {
        console.error("Backup error:", error);

        showMessage(
            "backup-create-message",
            error.message || "Unable to create backup.",
            "error"
        );

    } finally {
        resetButton(button, "Create Backup");
    }
}


// ==========================================
// DOWNLOAD BACKUP FILE
// ==========================================

function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}


// ==========================================
// VALIDATE BACKUP
// ==========================================

function validateBackup(data) {
    if (!data || data.format !== BACKUP_FORMAT) {
        throw new Error(
            "This is not a valid Future Memory Library backup."
        );
    }

    if (data.version !== BACKUP_VERSION) {
        throw new Error("This backup version is not supported.");
    }

    const requiredArrays = [
        "resources",
        "hashRecords",
        "hashHistory",
        "preservationChecksums",
        "preservationHistory",
        "files"
    ];

    for (const key of requiredArrays) {
        if (!Array.isArray(data[key])) {
            throw new Error(
                `Backup data is incomplete: ${key} is missing.`
            );
        }
    }

    for (const file of data.files) {
        if (
            file.resourceId === undefined ||
            typeof file.data !== "string"
        ) {
            throw new Error("A backup file record is invalid.");
        }
    }

    for (const resource of data.resources) {
        if (resource.id === undefined || resource.id === null) {
            throw new Error("A resource record has no ID.");
        }
    }
}


// ==========================================
// RESTORE DATABASE TABLES
// ==========================================

async function upsertTable(tableName, rows, conflictColumn = "id") {
    if (!Array.isArray(rows) || rows.length === 0) {
        return;
    }

    const { error } = await supabaseClient
        .from(tableName)
        .upsert(rows, {
            onConflict: conflictColumn
        });

    if (error) {
        throw new Error(
            `Unable to restore ${tableName}: ${error.message}`
        );
    }
}


async function restoreDatabaseTables(data) {
    // Parent table first
    await upsertTable(
        TABLES.resources,
        data.resources,
        "id"
    );

    // Resource-related tables
    await upsertTable(
        TABLES.hashRecords,
        data.hashRecords,
        "resource_id"
    );

    await upsertTable(
        TABLES.preservationChecksums,
        data.preservationChecksums,
        "resource_id"
    );

    // History tables
    await upsertTable(
        TABLES.hashHistory,
        data.hashHistory,
        "id"
    );

    await upsertTable(
        TABLES.preservationHistory,
        data.preservationHistory,
        "id"
    );
}


// ==========================================
// RESTORE LOCAL FILES
// ==========================================

async function restoreFiles(files) {
    if (!Array.isArray(files) || files.length === 0) {
        return;
    }

    const db = await openDatabase();

    return new Promise((resolve, reject) => {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);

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
            reject(
                transaction.error ||
                new Error("File restoration was cancelled.")
            );
        };
    });
}


// ==========================================
// RESTORE BACKUP
// ==========================================

async function restoreBackup() {
    if (currentRole !== "admin") {
        showMessage(
            "backup-restore-message",
            "Only administrators can restore backups.",
            "error"
        );
        return;
    }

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

    const confirmed = confirm(
        "The backup data will be merged with the current library data. " +
        "Existing records with matching IDs may be updated. " +
        "Newer records will not be automatically deleted. Continue?"
    );

    if (!confirmed) {
        return;
    }

    setButtonLoading(button, "Restoring...");

    try {
        const text = await file.text();
        const backupData = JSON.parse(text);

        validateBackup(backupData);

        // Restore database records
        await restoreDatabaseTables(backupData);

        // Restore files to this browser's IndexedDB
        await restoreFiles(backupData.files);

        const userResult = await supabaseClient.auth.getUser();

        if (userResult.error || !userResult.data.user) {
            throw new Error("Unable to identify the current administrator.");
        }

        // Record restore operation
        const { error: historyError } = await supabaseClient
            .from(TABLES.backupHistory)
            .insert({
                operation: "Restore",
                file_name: file.name,
                resources_count: backupData.resources.length,
                files_count: backupData.files.length,
                backup_size_bytes: file.size,
                status: "Successful",
                storage_path: null,
                created_by: userResult.data.user.id
            });

        if (historyError) {
            throw new Error(
                "Data was restored, but the restore history could not be saved: " +
                historyError.message
            );
        }

        fileInput.value = "";

        await loadData();

        updateOverview();
        renderBackupHistory();
        updateLocationStatus();

        showMessage(
            "backup-restore-message",
            "Backup restored successfully. Reloading the page...",
            "success"
        );

        setTimeout(() => {
            window.location.reload();
        }, 1500);

    } catch (error) {
        console.error("Restore error:", error);

        showMessage(
            "backup-restore-message",
            error.message || "Unable to restore this backup.",
            "error"
        );

    } finally {
        resetButton(button, "Restore Backup");
    }
}


// ==========================================
// BACKUP HISTORY
// ==========================================

function renderBackupHistory() {
    const tbody = document.getElementById("backup-history-body");
    const empty = document.getElementById("backup-history-empty");

    if (!tbody) return;

    tbody.innerHTML = "";

    if (backupHistory.length === 0) {
        if (empty) {
            empty.style.display = "block";
        }
        return;
    }

    if (empty) {
        empty.style.display = "none";
    }

    backupHistory.forEach(entry => {
        const row = document.createElement("tr");

        const values = [
            formatDate(entry.created_at),
            entry.resources_count ?? 0,
            entry.files_count ?? 0,
            formatSize(entry.backup_size_bytes || 0),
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


// ==========================================
// OVERVIEW
// ==========================================

function updateOverview() {
    const statCards = document.querySelectorAll(".backup-stat-card");

    if (statCards.length >= 3) {
        const locationNumber = statCards[0].querySelector(
            ".backup-stat-number"
        );

        const resourceNumber = statCards[1].querySelector(
            ".backup-stat-number"
        );

        const latestNumber = statCards[2].querySelector(
            ".backup-stat-number"
        );

        if (locationNumber) {
            locationNumber.textContent = "1";
        }

        if (resourceNumber) {
            resourceNumber.textContent = resources.length;
        }

        const latestBackup = backupHistory.find(
            entry =>
                entry.operation === "Backup" &&
                entry.status === "Successful"
        );

        if (latestNumber) {
            latestNumber.textContent = latestBackup
                ? formatDate(latestBackup.created_at)
                : "Not yet";
        }
    }
}


// ==========================================
// LOCATION STATUS
// ==========================================

function updateLocationStatus() {
    const locationCards = document.querySelectorAll(
        ".backup-location-card"
    );

    // These cards are informational in the current HTML.
    // Only Supabase Storage is connected by this script.

    if (locationCards.length > 0) {
        const firstCard = locationCards[0];
        const status = firstCard.querySelector(".backup-status");

        if (status) {
            status.textContent = "Connected";
        }
    }
}


// ==========================================
// UI HELPERS
// ==========================================

function showMessage(elementId, message, type = "") {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.className = type;
}


function setButtonLoading(button, text) {
    if (!button) return;

    button.disabled = true;
    button.dataset.originalText = button.textContent;
    button.textContent = text;
}


function resetButton(button, fallbackText) {
    if (!button) return;

    button.disabled = currentRole !== "admin";
    button.textContent = fallbackText;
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
    if (!bytes || bytes <= 0) {
        return "0 Bytes";
    }

    const units = ["Bytes", "KB", "MB", "GB", "TB"];

    const index = Math.min(
        Math.floor(Math.log(bytes) / Math.log(1024)),
        units.length - 1
    );

    return (
        (bytes / Math.pow(1024, index)).toFixed(2) +
        " " +
        units[index]
    );
}
