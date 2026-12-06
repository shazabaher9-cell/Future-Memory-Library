
const tableBody = document.getElementById("metadata-table-body");
const searchInput = document.getElementById("metadata-search");
const filterSelect = document.getElementById("metadata-filter");

const metadataForm = document.getElementById("metadata-form");

const editButton = document.getElementById("edit-metadata");
const saveButton = document.getElementById("save-metadata");
const cancelButton = document.getElementById("cancel-edit");

const detailsDescription = document.getElementById("details-description");
const detailsStatus = document.getElementById("details-status");
const metadataMessage = document.getElementById("metadata-message");

let resources = [];
let selectedResourceId = null;
let originalResource = null;

const fields = {
    title: document.getElementById("meta-title"),
    creator: document.getElementById("meta-creator"),
    year: document.getElementById("meta-year"),
    type: document.getElementById("meta-type"),
    format: document.getElementById("meta-format"),
    keywords: document.getElementById("meta-keywords"),
    description: document.getElementById("meta-description"),
    identifier: document.getElementById("meta-identifier"),
    metadata_notes: document.getElementById("meta-notes"),
    preservation_notes: document.getElementById("meta-preservation-notes")
};

// Calculate metadata status
function getMetadataStatus(resource) {
    const requiredFields = [
        resource.title,
        resource.creator,
        resource.year,
        resource.type,
        resource.format
    ];

    return requiredFields.every(
        field => String(field ?? "").trim() !== ""
    ) ? "Complete" : "Incomplete";
}

// Update statistics
function updateStatistics() {
    const total = resources.length;

    const complete = resources.filter(
        resource => getMetadataStatus(resource) === "Complete"
    ).length;

    const incomplete = total - complete;

    const completionRate = total > 0
        ? Math.round((complete / total) * 100)
        : 0;

    document.querySelector(".total-resources").textContent = total;
    document.querySelector(".complete-resources").textContent = complete;
    document.querySelector(".incomplete-resources").textContent = incomplete;
    document.querySelector(".completion-rate").textContent =
        `${completionRate}%`;
}

// Create status label
function createStatusLabel(status) {
    const label = document.createElement("span");

    label.className = "metadata-status";
    label.textContent = status;

    label.classList.add(
        status === "Complete" ? "complete" : "incomplete"
    );

    return label;
}

// Create table cell
function createCell(value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = value ?? "—";

    if (className) {
        cell.className = className;
    }

    return cell;
}

// Create resource row
function createResourceRow(resource) {
    const row = document.createElement("tr");

    row.appendChild(
        createCell(resource.title, "metadata-resource-title")
    );

    row.appendChild(createCell(resource.creator));
    row.appendChild(createCell(resource.identifier));
    row.appendChild(createCell(resource.type));

    const statusCell = document.createElement("td");
    statusCell.appendChild(
        createStatusLabel(getMetadataStatus(resource))
    );

    const actionsCell = document.createElement("td");
    const actionsContainer = document.createElement("div");

    actionsContainer.className = "metadata-actions";

    ["view", "edit"].forEach(action => {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "metadata-action";
        button.textContent = action === "view" ? "View" : "Edit";
        button.dataset.action = action;
        button.dataset.id = resource.id;

        actionsContainer.appendChild(button);
    });

    actionsCell.appendChild(actionsContainer);

    row.append(
        statusCell,
        actionsCell
    );

    return row;
}

// Display resources
function displayResources() {
    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedFilter = filterSelect.value;

    tableBody.replaceChildren();

    const filteredResources = resources.filter(resource => {
        const searchableText = [
            resource.title,
            resource.creator,
            resource.identifier,
            resource.type
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchTerm);

        const status = getMetadataStatus(resource);

        const matchesFilter =
            selectedFilter === "all" ||
            status === selectedFilter;

        return matchesSearch && matchesFilter;
    });

    if (filteredResources.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "No matching resources found.";

        row.appendChild(cell);
        tableBody.appendChild(row);
    } else {
        filteredResources.forEach(resource => {
            tableBody.appendChild(createResourceRow(resource));
        });
    }

    updateStatistics();
}

// Show resource details
function showResourceDetails(resource, editMode = false) {
    selectedResourceId = resource.id;
    originalResource = { ...resource };

    Object.entries(fields).forEach(([key, field]) => {
        field.value = resource[key] ?? "";
    });

    const status = getMetadataStatus(resource);

    detailsStatus.textContent = status;
    detailsStatus.className = "metadata-status";
    detailsStatus.classList.add(
        status === "Complete" ? "complete" : "incomplete"
    );

    detailsDescription.textContent =
        resource.title || "Selected Resource";

    setEditMode(editMode);

    metadataMessage.textContent = "";
    metadataMessage.className = "";

    document.getElementById("metadata-details").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

// Enable or disable editing
function setEditMode(enabled) {
    Object.values(fields).forEach(field => {
        field.disabled = !enabled;
    });

    editButton.disabled = !selectedResourceId;
    editButton.hidden = enabled;
    saveButton.hidden = !enabled;
    cancelButton.hidden = !enabled;
}

// Clear selected resource
function clearResourceDetails() {
    selectedResourceId = null;
    originalResource = null;

    metadataForm.reset();
    setEditMode(false);

    detailsDescription.textContent =
        "Select a resource to view or edit its metadata.";

    detailsStatus.textContent = "No Resource Selected";
    detailsStatus.className = "metadata-status";

    metadataMessage.textContent = "";
    metadataMessage.className = "";
}

// Load resources from Supabase
async function loadResources() {
    tableBody.innerHTML = "";

    const loadingRow = document.createElement("tr");
    const loadingCell = document.createElement("td");

    loadingCell.colSpan = 6;
    loadingCell.textContent = "Loading resources...";

    loadingRow.appendChild(loadingCell);
    tableBody.appendChild(loadingRow);

    try {
        const { data, error } = await supabaseClient
            .from("resources")
            .select("*");

        if (error) {
            throw error;
        }

        resources = data || [];

        displayResources();

        console.log("Metadata resources loaded:", resources);

    } catch (error) {
        console.error("Unable to load metadata resources:", error);

        tableBody.innerHTML = "";

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "Unable to load resources. Check the console.";

        row.appendChild(cell);
        tableBody.appendChild(row);

        metadataMessage.textContent =
            "Unable to load resources from Supabase.";
        metadataMessage.className = "error";
    }
}

// View and edit buttons
tableBody.addEventListener("click", event => {
    const button = event.target.closest("button[data-action]");

    if (!button) return;

    const resource = resources.find(
        item => String(item.id) === button.dataset.id
    );

    if (!resource) return;

    if (button.dataset.action === "view") {
        showResourceDetails(resource, false);
    }

    if (button.dataset.action === "edit") {
        showResourceDetails(resource, true);
    }
});

// Edit button
editButton.addEventListener("click", () => {
    if (selectedResourceId === null) return;

    setEditMode(true);
});

// Cancel editing
cancelButton.addEventListener("click", () => {
    if (!originalResource) return;

    showResourceDetails(originalResource, false);
});

// Save metadata changes
metadataForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (selectedResourceId === null) return;

    const updatedResource = {
        title: fields.title.value.trim(),
        creator: fields.creator.value.trim(),
        year: Number(fields.year.value),
        type: fields.type.value,
        format: fields.format.value,
        keywords: fields.keywords.value.trim(),
        description: fields.description.value.trim(),
        identifier: fields.identifier.value.trim(),
        metadata_notes: fields.metadata_notes.value.trim(),
        preservation_notes: fields.preservation_notes.value.trim(),
        metadata_status: getMetadataStatus({
            title: fields.title.value,
            creator: fields.creator.value,
            year: fields.year.value,
            type: fields.type.value,
            format: fields.format.value
        })
    };

    saveButton.disabled = true;
    metadataMessage.textContent = "Saving changes...";
    metadataMessage.className = "";

    try {
        const { error } = await supabaseClient
            .from("resources")
            .update(updatedResource)
            .eq("id", selectedResourceId);

        if (error) {
            throw error;
        }

        resources = resources.map(resource =>
            String(resource.id) === String(selectedResourceId)
                ? { ...resource, ...updatedResource }
                : resource
        );

        const savedResource = resources.find(
            resource => String(resource.id) === String(selectedResourceId)
        );

        showResourceDetails(savedResource, false);
displayResources();

if (typeof window.logActivity === "function") {
    await window.logActivity({
        action: "Metadata Updated",
        resource: savedResource.title,
        details: "Metadata records were successfully updated.",
        status: "Success"
    });
}

metadataMessage.textContent =
    "Metadata updated successfully in Supabase.";
metadataMessage.className = "success";

    } catch (error) {
        if (typeof window.logActivity === "function") {
    await window.logActivity({
        action: "Metadata Update Failed",
        resource: originalResource?.title || "Unknown resource",
        details: error.message || "Metadata update failed.",
        status: "Failed"
    });
}

        metadataMessage.textContent =
            "Unable to save changes. Check Supabase permissions.";
        metadataMessage.className = "error";

    } finally {
        saveButton.disabled = false;
    }
});

// Search and filter
searchInput.addEventListener("input", displayResources);
filterSelect.addEventListener("change", displayResources);

// Start
clearResourceDetails();
loadResources();
