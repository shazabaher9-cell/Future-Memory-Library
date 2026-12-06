
console.log("Digital Resources JS is working!");

const resourcesTableBody = document.getElementById("resources-table-body");

// Create table cell
function createCell(value, className = "") {
    const cell = document.createElement("td");
    cell.textContent = value || "—";

    if (className) {
        cell.className = className;
    }

    return cell;
}

// Get the latest preservation status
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

// Create resource row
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

    // Actions
    const actionsCell = document.createElement("td");
    actionsCell.dataset.label = "Actions";

    const actions = document.createElement("div");
    actions.className = "actions";

    const viewLink = document.createElement("a");
    viewLink.className = "btn btn-outline btn-small";
    viewLink.href =
        `resource-details.html?id=${encodeURIComponent(resource.id)}`;
    viewLink.textContent = "View Details";

    const editLink = document.createElement("a");
    editLink.className = "btn btn-outline btn-small";
    editLink.href =
        `add-resources.html?id=${encodeURIComponent(resource.id)}`;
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

        try {
            if (window.adminAccessReady) {
                await window.adminAccessReady;
            }

            const { error } = await supabaseClient
                .from("resources")
                .delete()
                .eq("id", resource.id);

            if (error) {
                console.error("Delete error:", error);

                alert(
                    "Unable to delete this resource. " +
                    "It may be linked to other preservation records."
                );

                deleteButton.disabled = false;
                return;
            }

            row.remove();
            alert("Resource deleted successfully!");

        } catch (error) {
            console.error("Delete operation failed:", error);
            alert("Something went wrong while deleting the resource.");
            deleteButton.disabled = false;
        }
    });

    actions.append(viewLink, editLink, deleteButton);
    actionsCell.appendChild(actions);
    row.appendChild(actionsCell);

    return row;
}

// Display loading or error messages
function displayTableMessage(message) {
    if (!resourcesTableBody) return;

    resourcesTableBody.innerHTML = "";

    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 7;
    cell.textContent = message;

    row.appendChild(cell);
    resourcesTableBody.appendChild(row);
}

// Load resources and their latest preservation statuses
async function displaySavedResources() {
    if (!resourcesTableBody) return;

    displayTableMessage("Loading resources...");

    try {
        // Wait for admin access check
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        // Check Supabase connection
        if (!window.supabaseClient) {
            throw new Error("Supabase client is not available.");
        }

        // Load resources
        const { data: resources, error: resourcesError } =
            await supabaseClient
                .from("resources")
                .select("*")
                .order("created_at", { ascending: false });

        if (resourcesError) {
            throw resourcesError;
        }

        if (!resources || resources.length === 0) {
            displayTableMessage("No resources found.");
            return;
        }

        // Load preservation checksums
        const { data: checksums, error: checksumsError } =
            await supabaseClient
                .from("preservation_checksums")
                .select("resource_id, integrity_status, last_checked_at");

        if (checksumsError) {
            throw checksumsError;
        }

        // Match each checksum with its resource
        const checksumsMap = new Map();

        (checksums || []).forEach((checksum) => {
            checksumsMap.set(
                String(checksum.resource_id),
                checksum
            );
        });

        // Merge the latest integrity information into each resource
        const linkedResources = resources.map((resource) => {
            const checksum = checksumsMap.get(String(resource.id));

            return {
                ...resource,

                integrity_status:
                    checksum?.integrity_status ||
                    resource.integrity_status ||
                    "Not Checked",

                last_integrity_check:
                    checksum?.last_checked_at || null
            };
        });

        // Display resources
        resourcesTableBody.innerHTML = "";

        linkedResources.forEach((resource) => {
            const row = createResourceRow(resource);
            resourcesTableBody.appendChild(row);
        });

        console.log(
            "Resources loaded and linked with preservation checksums:",
            linkedResources
        );

    } catch (error) {
        console.error("Unable to load resources:", error);

        displayTableMessage(
            "Unable to load resources. Please check the console."
        );
    }
}

// Start page
if (resourcesTableBody) {
    displaySavedResources();
}
