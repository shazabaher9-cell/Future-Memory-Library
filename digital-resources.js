console.log("Digital Resources JS is working!");
const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";
const urlParams = new URLSearchParams(window.location.search);
const editingResourceId = urlParams.get("id");

let editingResource = null;

if (editingResourceId) {
    const savedResources = JSON.parse(
        localStorage.getItem(RESOURCE_STORAGE_KEY) || "[]"
    );

    editingResource = savedResources.find(
        (resource) => resource.id === editingResourceId
    );
}
if (editingResource) {
    document.getElementById("f-title").value = editingResource.title || "";
    document.getElementById("f-creator").value = editingResource.creator || "";
    document.getElementById("f-year").value = editingResource.year || "";
    document.getElementById("f-type").value = editingResource.type || "";
    document.getElementById("f-format").value = editingResource.format || "";
    document.getElementById("f-keywords").value = editingResource.keywords || "";
    document.getElementById("f-desc").value = editingResource.description || "";
    document.getElementById("f-id").value = editingResource.identifier || "";
    document.getElementById("f-meta").value = editingResource.metadataNotes || "";
    document.getElementById("f-pres").value = editingResource.preservationNotes || "";
}
const resourcesTableBody = document.getElementById("resources-table-body");

function getSavedResources() {
    try {
        const savedResources = localStorage.getItem(RESOURCE_STORAGE_KEY);

        return savedResources ? JSON.parse(savedResources) : [];
    } catch (error) {
        console.error("Unable to read saved resources:", error);
        return [];
    }
}

function createCell(value, className = "") {
    const cell = document.createElement("td");

    cell.textContent = value || "—";

    if (className) {
        cell.className = className;
    }

    return cell;
}

function getPreservationStatus(resource) {
    if (resource.integrityStatus === "Verified") {
        return {
            text: "Preserved",
            className: "status-preserved"
        };
    }

    if (resource.integrityStatus === "Needs Review") {
        return {
            text: "Needs Review",
            className: "status-review"
        };
    }

    return {
        text: "Integrity Check Required",
        className: "status-check"
    };
}

function createResourceRow(resource) {
    const row = document.createElement("tr");

    const titleCell = createCell(resource.title, "title-cell");
    titleCell.dataset.label = "Resource Title";
    row.appendChild(titleCell);

    const creatorCell = createCell(resource.creator);
    creatorCell.dataset.label = "Creator / Author";
    row.appendChild(creatorCell);

    const typeCell = createCell(resource.type);
    typeCell.dataset.label = "Resource Type";
    row.appendChild(typeCell);

    const formatCell = document.createElement("td");
    formatCell.dataset.label = "File Format";

    const formatTag = document.createElement("span");
    formatTag.className = "format-tag";
    formatTag.textContent = resource.format || "—";

    formatCell.appendChild(formatTag);
    row.appendChild(formatCell);

    const dateCell = createCell(
        resource.createdAt
            ? resource.createdAt.slice(0, 10)
            : "—"
    );
    dateCell.dataset.label = "Date Added";
    row.appendChild(dateCell);

    const status = getPreservationStatus(resource);

    const statusCell = document.createElement("td");
    statusCell.dataset.label = "Status";

    const statusTag = document.createElement("span");
    statusTag.className = `status ${status.className}`;
    statusTag.textContent = status.text;

    statusCell.appendChild(statusTag);
    row.appendChild(statusCell);

    const actionsCell = document.createElement("td");
    actionsCell.dataset.label = "Actions";

    const actions = document.createElement("div");
    actions.className = "actions";

    const viewLink = document.createElement("a");
viewLink.className = "btn btn-outline btn-small";
viewLink.href = `resource-details.html?id=${encodeURIComponent(resource.id)}`;
viewLink.textContent = "View Details";

    const editLink = document.createElement("a");
editLink.className = "btn btn-outline btn-small";
editLink.href = `add-resources.html?id=${encodeURIComponent(resource.id)}`;
editLink.textContent = "Edit";

    const deleteLink = document.createElement("button");
deleteLink.type = "button";
deleteLink.className = "btn btn-outline btn-small";
deleteLink.textContent = "Delete";

deleteLink.addEventListener("click", () => {
    const confirmed = confirm("Are you sure you want to delete this resource?");

    if (!confirmed) {
        return;
    }

    const updatedResources = getSavedResources().filter(
        (item) => item.id !== resource.id
    );

    localStorage.setItem(
        RESOURCE_STORAGE_KEY,
        JSON.stringify(updatedResources)
    );

    row.remove();
});

    actions.append(viewLink, editLink, deleteLink);
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);

    return row;
}

function displaySavedResources() {
    const savedResources = getSavedResources();

    savedResources.forEach((resource) => {
        const row = createResourceRow(resource);
        resourcesTableBody.appendChild(row);
    });
}

if (resourcesTableBody) {
    displaySavedResources();
}