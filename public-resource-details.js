
const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";

const resourceTitle = document.getElementById("resource-title");
const resourceType = document.getElementById("resource-type");
const resourceDescription = document.getElementById("resource-description");
const resourceMetadata = document.getElementById("resource-metadata");
const preservationStatus = document.getElementById("preservation-status");
const preservationNotes = document.getElementById("preservation-notes");

function getResourceById() {
    const params = new URLSearchParams(window.location.search);
    const resourceId = params.get("id");

    if (!resourceId) {
        return null;
    }

    try {
        const resources = JSON.parse(
            localStorage.getItem(RESOURCE_STORAGE_KEY) || "[]"
        );

        return resources.find(resource => resource.id === resourceId) || null;

    } catch (error) {
        console.error("Unable to load resource:", error);
        return null;
    }
}

function addMetadata(label, value) {
    if (!value) {
        return;
    }

    const item = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");

    term.textContent = label;
    description.textContent = value;

    item.append(term, description);
    resourceMetadata.appendChild(item);
}

function displayResource() {
    const resource = getResourceById();

    if (!resource) {
        resourceTitle.textContent = "Resource Not Found";
        resourceDescription.textContent =
            "The requested resource could not be found in the collection.";

        resourceType.textContent = "Unavailable";
        preservationStatus.textContent = "";
        preservationNotes.textContent = "";
        return;
    }

    document.title = `${resource.title} | Future Memory Library`;

    resourceTitle.textContent = resource.title || "Untitled Resource";
    resourceType.textContent = resource.type || "Digital Resource";
    resourceDescription.textContent =
        resource.description || "No description available.";

    addMetadata("Creator", resource.creator);
    addMetadata("Publication Year", resource.year);
    addMetadata("Resource Type", resource.type);
    addMetadata("File Format", resource.format);
    addMetadata("Keywords", resource.keywords);
    addMetadata("Identifier", resource.identifier);

    const status = resource.integrityStatus || "Not Checked";

    preservationStatus.textContent =
        `Integrity Status: ${status}`;

    preservationNotes.textContent =
        resource.preservationNotes || "No preservation notes available.";
}

displayResource();
