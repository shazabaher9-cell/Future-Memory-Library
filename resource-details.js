
const resourceTitle = document.getElementById("resource-title");
const resourceDetails = document.getElementById("resource-details");

function addDetail(container, label, value) {
    const item = document.createElement("div");
    item.className = "resource-detail-item";

    const heading = document.createElement("h3");
    heading.textContent = label;

    const content = document.createElement("p");
    content.textContent =
        value !== null && value !== undefined && value !== ""
            ? value
            : "Not provided";

    item.append(heading, content);
    container.appendChild(item);
}

async function displayResource() {
    const params = new URLSearchParams(window.location.search);
    const resourceId = params.get("id");

    if (!resourceId) {
        showNotFound();
        return;
    }

    const { data: resource, error } = await supabaseClient
        .from("resources")
        .select("*")
        .eq("id", resourceId)
        .single();

    if (error) {
        console.error("Unable to load resource:", error);
        showNotFound();
        return;
    }

    resourceTitle.textContent = resource.title || "Untitled Resource";

    document.title =
        `${resource.title || "Resource Details"} | Future Memory Library`;

    resourceDetails.innerHTML = "";

    addDetail(resourceDetails, "Resource Title", resource.title);
    addDetail(resourceDetails, "Creator / Author", resource.creator);
    addDetail(resourceDetails, "Publication Year", resource.year);
    addDetail(resourceDetails, "Resource Type", resource.type);
    addDetail(resourceDetails, "File Format", resource.format);
    addDetail(resourceDetails, "Keywords", resource.keywords);
    addDetail(resourceDetails, "Description", resource.description);
    addDetail(resourceDetails, "Identifier", resource.identifier);
    addDetail(resourceDetails, "Metadata Notes", resource.metadata_notes);
    addDetail(resourceDetails, "Preservation Notes", resource.preservation_notes);
    addDetail(resourceDetails, "Integrity Status", resource.integrity_status);
    addDetail(resourceDetails, "Metadata Status", resource.metadata_status);

    addDetail(
        resourceDetails,
        "Date Added",
        resource.created_at
            ? new Date(resource.created_at).toLocaleString()
            : "Not provided"
    );
}

function showNotFound() {
    resourceTitle.textContent = "Resource Not Found";
    resourceDetails.innerHTML = "";

    const message = document.createElement("p");
    message.textContent =
        "This resource could not be found in the collection.";

    resourceDetails.appendChild(message);
}

displayResource();
