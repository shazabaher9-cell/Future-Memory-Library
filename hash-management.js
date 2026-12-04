"use strict";


const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";
const SCHEDULE_KEY = "futureMemoryLibraryLastScheduledCheck";
const HISTORY_KEY = "futureMemoryLibraryHashHistory";

const DB_NAME = "futureMemoryLibraryFiles";
const DB_VERSION = 1;
const STORE_NAME = "resourceFiles";

const HASH_ALGORITHM = "SHA-256";
const CHECK_INTERVAL = 7 * 24 * 60 * 60 * 1000;

let resources = [];
let selectedResourceId = null;
let hashHistory = [];



document.addEventListener("DOMContentLoaded", async () => {
  loadData();
  bindEvents();

  try {
    await openFileDatabase();
    renderEverything();
    await runScheduledCheckIfDue();
  } catch (error) {
    console.error(error);
    showNotice("Unable to initialize the file storage system.");
  }
});


function loadData() {
  try {
    resources = JSON.parse(
      localStorage.getItem(RESOURCE_STORAGE_KEY) || "[]"
    );

    hashHistory = JSON.parse(
      localStorage.getItem(HISTORY_KEY) || "[]"
    );
  } catch (error) {
    resources = [];
    hashHistory = [];
    console.error("Unable to load saved data:", error);
  }
}


function saveResources() {
  localStorage.setItem(
    RESOURCE_STORAGE_KEY,
    JSON.stringify(resources)
  );
}


function saveHistory() {
  localStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(hashHistory)
  );
}


function bindEvents() {
  document.getElementById("hash-search")
    .addEventListener("input", renderResources);

  document.getElementById("hash-filter")
    .addEventListener("change", renderResources);

  document.getElementById("hash-resource-select")
    .addEventListener("change", event => {
      selectedResourceId = event.target.value || null;
      updateComparison();
    });

  document.getElementById("register-hash")
    .addEventListener("click", registerOriginalHash);

  document.getElementById("run-hash-check")
    .addEventListener("click", () => runIntegrityCheck("manual"));

  document.getElementById("export-hash-report")
    .addEventListener("click", exportReport);
}



let databasePromise;

function openFileDatabase() {
  if (databasePromise) return databasePromise;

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

    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);
  });

  return databasePromise;
}


async function saveFile(resourceId, file) {
  const db = await openFileDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");

    transaction.objectStore(STORE_NAME).put({
      resourceId,
      fileBlob: file,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      savedAt: new Date().toISOString()
    });

    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}


async function getStoredFile(resourceId) {
  const db = await openFileDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");

    const request = transaction
      .objectStore(STORE_NAME)
      .get(resourceId);

    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}


async function calculateSHA256(file) {
  if (!window.crypto || !crypto.subtle) {
    throw new Error(
      "SHA-256 requires a secure browser context. Open the project using localhost or Live Server."
    );
  }

  const buffer = await file.arrayBuffer();

  const hashBuffer = await crypto.subtle.digest(
    HASH_ALGORITHM,
    buffer
  );

  return Array.from(new Uint8Array(hashBuffer))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}



function getResource(id) {
  return resources.find(resource => resource.id === id);
}


function getResourceName(resource) {
  return resource.title || "Untitled Resource";
}


function getResourceFormat(resource) {
  return resource.format || "Not specified";
}


function getStatus(resource) {
    const originalHash = resource.originalHash || resource.checksum;

    if (!originalHash) {
        return "unregistered";
    }

    const status = resource.hashStatus;

    if (status === "changed" || resource.integrityStatus === "Needs Review") {
        return "changed";
    }

    if (status === "missing") {
        return "missing";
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
  if (!hash) return "Not available";

  return hash.slice(0, 16) + "...";
}


function formatDate(date) {
  if (!date) return "Not checked";

  return new Date(date).toLocaleString();
}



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



function renderResources() {
  const tbody = document.getElementById("hash-table-body");
  const empty = document.getElementById("hash-empty");

  const search = document.getElementById("hash-search")
    .value.toLowerCase();

  const filter = document.getElementById("hash-filter").value;

  tbody.innerHTML = "";

  const filteredResources = resources.filter(resource => {
    const matchesSearch =
      getResourceName(resource).toLowerCase().includes(search) ||
      getResourceFormat(resource).toLowerCase().includes(search);

    const matchesFilter =
      filter === "all" || getStatus(resource) === filter;

    return matchesSearch && matchesFilter;
  });

  empty.hidden = filteredResources.length > 0;

  filteredResources.forEach(resource => {
    const status = getStatus(resource);

    const row = document.createElement("tr");

    const values = [
      getResourceName(resource),
      getResourceFormat(resource),
      shortenHash(resource.originalHash || resource.checksum),
      shortenHash(resource.latestHash || resource.latestChecksum || resource.checksum),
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



function renderResourceSelect() {
  const select = document.getElementById("hash-resource-select");

  select.innerHTML = '<option value="">Choose a resource</option>';

  resources.forEach(resource => {
    const option = document.createElement("option");

    option.value = resource.id;
    option.textContent = getResourceName(resource);

    select.appendChild(option);
  });
}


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




function updateComparison() {
  const resource = getResource(selectedResourceId);

  const original = document.getElementById("comparison-original");
  const latest = document.getElementById("comparison-latest");
  const result = document.getElementById("comparison-result");

  if (!resource) {
    original.textContent = "Not available";
    latest.textContent = "Not available";

    result.textContent = "Select a resource to view its comparison.";
    result.className = "hash-comparison-result";

    return;
  }

  original.textContent = resource.originalHash || resource.checksum || "Not registered";
latest.textContent = resource.latestHash || resource.latestChecksum || resource.checksum || "Not calculated";

  const status = getStatus(resource);

  if (status === "verified") {
    result.textContent =
      "Verified: The latest hash matches the original hash.";

    result.className = "hash-comparison-result success";

  } else if (status === "changed") {
    result.textContent =
      "Warning: The latest hash differs from the original hash.";

    result.className = "hash-comparison-result error";

  } else if (status === "missing") {
    result.textContent =
      "The original file could not be found in local storage.";

    result.className = "hash-comparison-result error";

  } else {
    result.textContent =
      "No original hash has been registered for this resource.";

    result.className = "hash-comparison-result";
  }
}



async function registerOriginalHash() {
  const resourceId = document.getElementById("hash-resource-select").value;

  const fileInput = document.getElementById("hash-file-input");
  const file = fileInput.files[0];

  const message = document.getElementById("hash-register-message");
  const button = document.getElementById("register-hash");

  message.textContent = "";
  message.className = "hash-message";

  if (!resourceId) {
    showMessage(message, "Please select a resource.", "error");
    return;
  }

  if (!file) {
    showMessage(message, "Please choose a file first.", "error");
    return;
  }

  const resource = getResource(resourceId);

  if (!resource) {
    showMessage(message, "Resource not found.", "error");
    return;
  }

  if (resource.originalHash) {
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

    await saveFile(resourceId, file);
    resource.originalHash = hash;
    resource.latestHash = hash;
    resource.hashAlgorithm = HASH_ALGORITHM;
    resource.hashCreatedAt = new Date().toISOString();
    resource.hashLastChecked = new Date().toISOString();
    resource.hashStatus = "verified";

    // Keep compatibility with Preservation Monitoring.
    resource.checksum = hash;
    resource.checksumAlgorithm = HASH_ALGORITHM;
    resource.checksumCreatedAt = resource.hashCreatedAt;
    resource.latestChecksum = hash;
    resource.lastIntegrityCheck = resource.hashLastChecked;
    resource.integrityStatus = "Verified";
    resource.preservationStatus = "Verified";
    resource.fileName = file.name;

    addHistoryEntry(resource, hash, "verified", "registration");

    saveResources();

    fileInput.value = "";

    showMessage(
      message,
      "Original SHA-256 hash registered successfully.",
      "success"
    );

    showNotice("Original hash saved successfully.");

    renderEverything();

    updateComparison();

  } catch (error) {
    console.error(error);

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



function addHistoryEntry(resource, calculatedHash, result, checkType) {
  const entry = {
    id: crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now().toString(),

    resourceId: resource.id,
    resourceTitle: getResourceName(resource),

    originalHash: resource.originalHash || "",
    calculatedHash: calculatedHash || "",

    result,
    checkType,

    date: new Date().toISOString()
  };

  hashHistory.unshift(entry);

  // Keep the most recent 1000 entries.
  hashHistory = hashHistory.slice(0, 1000);

  saveHistory();

  // Also preserve the history inside the resource record.
  if (!Array.isArray(resource.hashHistory)) {
    resource.hashHistory = [];
  }

  resource.hashHistory.unshift(entry);

  resource.hashHistory = resource.hashHistory.slice(0, 100);
}


function renderHistory() {
  const tbody = document.getElementById("hash-history-body");
  const empty = document.getElementById("hash-history-empty");

  tbody.innerHTML = "";

  empty.hidden = hashHistory.length > 0;

  hashHistory.forEach(entry => {
    const row = document.createElement("tr");

    const values = [
      formatDate(entry.date),
      entry.resourceTitle,
      shortenHash(entry.originalHash),
      shortenHash(entry.calculatedHash),
      getStatusLabel(entry.result),
      entry.checkType === "scheduled"
        ? "Weekly"
        : entry.checkType === "manual"
          ? "Manual"
          : "Registration"
    ];

    values.forEach((value, index) => {
      const cell = document.createElement("td");

      if (index === 4) {
        const badge = document.createElement("span");

        badge.className = `hash-status ${entry.result}`;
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



async function checkOneResource(resource, checkType) {
  if (!resource.originalHash) {
    return "unregistered";
  }

  try {
    const storedRecord = await getStoredFile(resource.id);

    if (!storedRecord || !(storedRecord.fileBlob || storedRecord.file)) {
      resource.hashStatus = "missing";
      resource.integrityStatus = "Needs Review";

      resource.hashLastChecked = new Date().toISOString();
      resource.lastIntegrityCheck = resource.hashLastChecked;

      addHistoryEntry(resource, "", "missing", checkType);

      return "missing";
    }
    const storedFile = storedRecord.fileBlob || storedRecord.file;
    const newHash = await calculateSHA256(storedFile);

    const isMatch = newHash === resource.originalHash;

    const result = isMatch ? "verified" : "changed";

    resource.latestHash = newHash;
    resource.latestChecksum = newHash;

    resource.hashLastChecked = new Date().toISOString();
    resource.lastIntegrityCheck = resource.hashLastChecked;

    resource.hashStatus = result;

    resource.integrityStatus = isMatch
      ? "Verified"
      : "Needs Review";

    resource.preservationStatus = resource.integrityStatus;

    addHistoryEntry(resource, newHash, result, checkType);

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


async function runIntegrityCheck(checkType = "manual") {
  const button = document.getElementById("run-hash-check");

  button.disabled = true;
  button.textContent = "Checking...";

  let checked = 0;
  let verified = 0;
  let changed = 0;
  let missing = 0;
  let errors = 0;

  try {
    for (const resource of resources) {
      if (!resource.originalHash) continue;

      const result = await checkOneResource(resource, checkType);

      if (result === "verified") verified++;
      if (result === "changed") changed++;
      if (result === "missing") missing++;
      if (result === "error") errors++;

      if (
        result === "verified" ||
        result === "changed" ||
        result === "missing"
      ) {
        checked++;
      }
    }

    saveResources();

    if (checkType === "scheduled") {
      localStorage.setItem(SCHEDULE_KEY, new Date().toISOString());
    }

    renderEverything();
    updateComparison();

    showNotice(
      `Check completed. Checked: ${checked} | Verified: ${verified} | Changed: ${changed} | Missing: ${missing} | Errors: ${errors}`
    );

  } catch (error) {
    console.error(error);
    showNotice("The integrity check could not be completed.");

  } finally {
    button.disabled = false;
    button.textContent = "Run Integrity Check";
    updateScheduleDisplay();
  }
}


async function runScheduledCheckIfDue() {
  const lastCheck = localStorage.getItem(SCHEDULE_KEY);

  if (!lastCheck) {
    updateScheduleDisplay();
    return;
  }

  const lastTime = new Date(lastCheck).getTime();

  if (!Number.isFinite(lastTime)) {
    updateScheduleDisplay();
    return;
  }

  const timePassed = Date.now() - lastTime;

  if (timePassed >= CHECK_INTERVAL) {
    showNotice("A weekly integrity check is due. Starting now.");

    await runIntegrityCheck("scheduled");

  } else {
    updateScheduleDisplay();
  }
}


function updateScheduleDisplay() {
  const lastCheck = localStorage.getItem(SCHEDULE_KEY);

  const lastElement = document.getElementById("hash-last-scheduled");
  const nextElement = document.getElementById("hash-next-check");

  if (!lastCheck) {
    lastElement.textContent = "Last scheduled check: Not performed";
    nextElement.textContent = "Next check: Pending first scheduled check";
    return;
  }

  const lastDate = new Date(lastCheck);
  const nextDate = new Date(lastDate.getTime() + CHECK_INTERVAL);

  lastElement.textContent =
    `Last scheduled check: ${formatDate(lastCheck)}`;

  if (Date.now() >= nextDate.getTime()) {
    nextElement.textContent = "Next check: Due now";

  } else {
    nextElement.textContent =
      `Next check: ${formatDate(nextDate)}`;
  }
}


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
      const safeValue = String(value ?? "").replace(/"/g, '""');
      return "${safeValue}";
    }).join(",")
  ).join("\n");

  const blob = new Blob(
    ["\uFEFF" + csv],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;
  link.download = `Future-Memory-Hash-Report-${new Date()
    .toISOString()
    .slice(0, 10)}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showNotice("Hash report exported successfully.");
}


function showMessage(element, message, type) {
  element.textContent = message;
  element.className = `hash-message ${type}`;
}


function showNotice(message) {
  const notice = document.getElementById("hash-notice");

  notice.textContent = message;
  notice.classList.add("show");

  clearTimeout(showNotice.timeout);

  showNotice.timeout = setTimeout(() => {
    notice.classList.remove("show");
  }, 6000);
}


function renderEverything() {
  renderResources();
  renderResourceSelect();
  renderHistory();
  updateStatistics();
  updateComparison();
  updateScheduleDisplay();
}