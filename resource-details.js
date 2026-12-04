
const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";

const resourceTitle = document.getElementById("resource-title");
const resourceDetails = document.getElementById("resource-details");

function getResourceById() {
    const params = new URLSearchParams(window.location.search);
    const resourceId = params.get("id");

    if (!resourceId) return null;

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

function addDetail(container, label, value) {
    const item = document.createElement("div");
    item.className = "resource-detail-item";

    const heading = document.createElement("h3");
    heading.textContent = label;

    const content = document.createElement("p");
    content.textContent = value || "Not provided";

    item.append(heading, content);
    container.appendChild(item);
}

function displayResource() {
    const resource = getResourceById();

    if (!resource) {
        resourceTitle.textContent = "Resource Not Found";
        resourceDetails.innerHTML = "";

        const message = document.createElement("p");
        message.textContent = "This resource could not be found in the collection.";
        resourceDetails.appendChild(message);
        return;
    }

    resourceTitle.textContent = resource.title || "Untitled Resource";
    document.title = `${resource.title || "Resource Details"} | Future Memory Library`;

    resourceDetails.innerHTML = "";

    addDetail(resourceDetails, "Resource Title", resource.title);
    addDetail(resourceDetails, "Creator / Author", resource.creator);
    addDetail(resourceDetails, "Publication Year", resource.year);
    addDetail(resourceDetails, "Resource Type", resource.type);
    addDetail(resourceDetails, "File Format", resource.format);
    addDetail(resourceDetails, "Keywords", resource.keywords);
    addDetail(resourceDetails, "Description", resource.description);
    addDetail(resourceDetails, "Identifier", resource.identifier);
    addDetail(resourceDetails, "Metadata Notes", resource.metadataNotes);
    addDetail(resourceDetails, "Preservation Notes", resource.preservationNotes);
    addDetail(resourceDetails, "Integrity Status", resource.integrityStatus);
    addDetail(resourceDetails, "Metadata Status", resource.metadataStatus);
    addDetail(resourceDetails, "Date Added", resource.createdAt
        ? new Date(resource.createdAt).toLocaleString()
        : "Not provided");
}

displayResource();
