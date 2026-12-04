
console.log("Digital Resources JS is working!");

const resourcesTableBody = document.getElementById("resources-table-body");

function createCell(value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = value || "—";

    if (className) {
        cell.className = className;
    }

    return cell;
}

function getPreservationStatus(resource) {
    const integrityStatus = resource.integrity_status || "";

    if (integrityStatus === "Verified") {
        return {
            text: "Preserved",
            className: "status-preserved"
        };
    }

    if (integrityStatus === "Needs Review") {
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
        resource.created_at
            ? resource.created_at.slice(0, 10)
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

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-outline btn-small";
    deleteButton.textContent = "Delete";

    deleteButton.addEventListener("click", async () => {
        const confirmed = confirm(
            "Are you sure you want to delete this resource?"
        );

        if (!confirmed) return;

        deleteButton.disabled = true;

        const { error } = await supabaseClient
            .from("resources")
            .delete()
            .eq("id", resource.id);

        if (error) {
            console.error("Delete error:", error);
            alert("Unable to delete resource. Please try again.");
            deleteButton.disabled = false;
            return;
        }

        row.remove();
        alert("Resource deleted successfully!");
    });

    actions.append(viewLink, editLink, deleteButton);
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);

    return row;
}

async function displaySavedResources() {
    if (!resourcesTableBody) return;

    resourcesTableBody.innerHTML = "";

    const loadingRow = document.createElement("tr");
    const loadingCell = document.createElement("td");
    loadingCell.colSpan = 7;
    loadingCell.textContent = "Loading resources...";
    loadingRow.appendChild(loadingCell);
    resourcesTableBody.appendChild(loadingRow);

    const { data, error } = await supabaseClient
        .from("resources")
        .select("*");

    resourcesTableBody.innerHTML = "";

    if (error) {
        console.error("Supabase Error:", error);

        const errorRow = document.createElement("tr");
        const errorCell = document.createElement("td");
        errorCell.colSpan = 7;
        errorCell.textContent = "Unable to load resources. Check the console.";
        errorRow.appendChild(errorCell);
        resourcesTableBody.appendChild(errorRow);

        return;
    }

    if (!data || data.length === 0) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");
        emptyCell.colSpan = 7;
        emptyCell.textContent = "No resources found.";
        emptyRow.appendChild(emptyCell);
        resourcesTableBody.appendChild(emptyRow);
        return;
    }

    data.forEach((resource) => {
        const row = createResourceRow(resource);
        resourcesTableBody.appendChild(row);
    });

    console.log("Resources loaded from Supabase:", data);
}

if (resourcesTableBody) {
    displaySavedResources();
}
