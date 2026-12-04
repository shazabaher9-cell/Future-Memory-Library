const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";


const tableBody = document.getElementById("metadata-table-body");
const emptyMessage = document.getElementById("metadata-empty");

const searchInput = document.getElementById("metadata-search");
const filterSelect = document.getElementById("metadata-filter");

const metadataForm = document.getElementById("metadata-form");

const editButton = document.getElementById("edit-metadata");
const saveButton = document.getElementById("save-metadata");
const cancelButton = document.getElementById("cancel-edit");

const detailsDescription = document.getElementById("details-description");
const detailsStatus = document.getElementById("details-status");
const metadataMessage = document.getElementById("metadata-message");

let selectedResourceId = null;
let originalResource = null;


function getSavedResources() {
    try {
        const savedResources = localStorage.getItem(RESOURCE_STORAGE_KEY);

        return savedResources ? JSON.parse(savedResources) : [];
    } catch (error) {
        console.error("Unable to read resources:", error);
        return [];
    }
}


function saveResources(resources) {
    localStorage.setItem(
        RESOURCE_STORAGE_KEY,
        JSON.stringify(resources)
    );
}


function getMetadataStatus(resource) {
    const requiredFields = [
        resource.title,
        resource.creator,
        resource.year,
        resource.type,
        resource.format
    ];

    const isComplete = requiredFields.every(
        (field) => String(field ?? "").trim() !== ""
    );

    return isComplete ? "Complete" : "Incomplete";
}



function updateStatistics(resources) {
    const total = resources.length;

    const complete = resources.filter(
        (resource) => getMetadataStatus(resource) === "Complete"
    ).length;

    const incomplete = total - complete;

    const completionRate = total > 0
        ? Math.round((complete / total) * 100)
        : 0;

    document.getElementById("total-resources").textContent = total;
    document.getElementById("complete-resources").textContent = complete;
    document.getElementById("incomplete-resources").textContent = incomplete;
    document.getElementById("completion-rate").textContent =
        `${completionRate}%`;
}



function createStatusLabel(status) {
    const label = document.createElement("span");

    label.className = "metadata-status";
    label.textContent = status;

    if (status === "Complete") {
        label.classList.add("complete");
    } else {
        label.classList.add("incomplete");
    }

    return label;
}

function createCell(value, className = "") {
    const cell = document.createElement("td");

    cell.textContent = value || "—";

    if (className) {
        cell.className = className;
    }

    return cell;
}



function createResourceRow(resource) {
    const row = document.createElement("tr");

    const titleCell = createCell(
        resource.title,
        "metadata-resource-title"
    );

    const creatorCell = createCell(resource.creator);
    const identifierCell = createCell(resource.identifier);
    const typeCell = createCell(resource.type);

    const statusCell = document.createElement("td");
    statusCell.appendChild(
        createStatusLabel(getMetadataStatus(resource))
    );

    const actionsCell = document.createElement("td");

    const actionsContainer = document.createElement("div");
    actionsContainer.className = "metadata-actions";

    const viewButton = document.createElement("button");
    viewButton.type = "button";
    viewButton.className = "metadata-action";
    viewButton.textContent = "View";
    viewButton.dataset.action = "view";
    viewButton.dataset.id = resource.id;
    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "metadata-action";
    editButton.textContent = "Edit";
    editButton.dataset.action = "edit";
    editButton.dataset.id = resource.id;

    actionsContainer.append(viewButton, editButton);
    actionsCell.appendChild(actionsContainer);

    row.append(
        titleCell,
        creatorCell,
        identifierCell,
        typeCell,
        statusCell,
        actionsCell
    );

    return row;
}

function displayResources() {
    const resources = getSavedResources();

    const searchTerm = searchInput.value.trim().toLowerCase();
    const selectedFilter = filterSelect.value;

    tableBody.replaceChildren();

    const filteredResources = resources.filter((resource) => {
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

    filteredResources.forEach((resource) => {
        tableBody.appendChild(createResourceRow(resource));
    });

    emptyMessage.hidden = filteredResources.length !== 0;

    updateStatistics(resources);
}



const fields = {
    title: document.getElementById("meta-title"),
    creator: document.getElementById("meta-creator"),
    year: document.getElementById("meta-year"),
    type: document.getElementById("meta-type"),
    format: document.getElementById("meta-format"),
    keywords: document.getElementById("meta-keywords"),
    description: document.getElementById("meta-description"),
    identifier: document.getElementById("meta-identifier"),
    metadataNotes: document.getElementById("meta-notes"),
    preservationNotes: document.getElementById("meta-preservation-notes")
};



function showResourceDetails(resource, editMode = false) {
    selectedResourceId = resource.id;
    originalResource = { ...resource };

    fields.title.value = resource.title || "";
    fields.creator.value = resource.creator || "";
    fields.year.value = resource.year || "";
    fields.type.value = resource.type || "";
    fields.format.value = resource.format || "";
    fields.keywords.value = resource.keywords || "";
    fields.description.value = resource.description || "";
    fields.identifier.value = resource.identifier || "";
    fields.metadataNotes.value = resource.metadataNotes || "";
    fields.preservationNotes.value = resource.preservationNotes || "";

    const status = getMetadataStatus(resource);

    detailsStatus.textContent = status;
    detailsStatus.className = "metadata-status";

    detailsStatus.classList.add(
        status === "Complete" ? "complete" : "incomplete"
    );

    detailsDescription.textContent = resource.title || "Selected Resource";

    setEditMode(editMode);

    metadataMessage.textContent = "";
    metadataMessage.className = "";

    document.getElementById("metadata-details").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}


function setEditMode(enabled) {
    Object.values(fields).forEach((field) => {
        field.disabled = !enabled;
    });

    editButton.disabled = !selectedResourceId;

    editButton.hidden = enabled;
    saveButton.hidden = !enabled;
    cancelButton.hidden = !enabled;
}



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



tableBody.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");

    if (!button) {
        return;
    }

    const resourceId = button.dataset.id;
    const action = button.dataset.action;

    const resource = getSavedResources().find(
        (item) => item.id === resourceId
    );

    if (!resource) {
        return;
    }

    if (action === "view") {
        showResourceDetails(resource, false);
    }

    if (action === "edit") {
        showResourceDetails(resource, true);
    }
});


editButton.addEventListener("click", () => {
    if (!selectedResourceId) {
        return;
    }

    setEditMode(true);
});



cancelButton.addEventListener("click", () => {
    if (!originalResource) {
        return;
    }

    showResourceDetails(originalResource, false);
});



metadataForm.addEventListener("submit", (event) => {
    event.preventDefault();

    if (!selectedResourceId) {
        return;
    }

    const resources = getSavedResources();

    const resourceIndex = resources.findIndex(
        (resource) => resource.id === selectedResourceId
    );

    if (resourceIndex === -1) {
        metadataMessage.textContent = "Resource not found.";
        metadataMessage.className = "error";
        return;
    }

    const updatedResource = {
        ...resources[resourceIndex],

        title: fields.title.value.trim(),
        creator: fields.creator.value.trim(),
        year: fields.year.value,
        type: fields.type.value,
        format: fields.format.value,
        keywords: fields.keywords.value.trim(),
        description: fields.description.value.trim(),
        identifier: fields.identifier.value.trim(),
        metadataNotes: fields.metadataNotes.value.trim(),
        preservationNotes: fields.preservationNotes.value.trim()
    };

    updatedResource.metadataStatus =
        getMetadataStatus(updatedResource);

    resources[resourceIndex] = updatedResource;

    saveResources(resources);

    showResourceDetails(updatedResource, false);

    displayResources();

    metadataMessage.textContent = "Metadata updated successfully.";
    metadataMessage.className = "success";
});


searchInput.addEventListener("input", displayResources);

filterSelect.addEventListener("change", displayResources);

displayResources();
clearResourceDetails();