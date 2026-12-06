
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

    try {
        // Wait for admin access check
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        if (!window.supabaseClient) {
            throw new Error("Supabase client is not available.");
        }

        // Load resource information
        const { data: resource, error } = await supabaseClient
            .from("resources")
            .select("*")
            .eq("id", resourceId)
            .single();

        if (error) {
            throw error;
        }

        // Load preservation information
        const {
            data: checksum,
            error: checksumError
        } = await supabaseClient
            .from("preservation_checksums")
            .select("integrity_status, last_checked_at, checksum, algorithm")
            .eq("resource_id", resourceId)
            .maybeSingle();

        if (checksumError) {
            console.error(
                "Unable to load preservation information:",
                checksumError
            );
        }

        // Use the preservation table as the latest integrity source
        const integrityStatus =
            checksum?.integrity_status ||
            resource.integrity_status ||
            "Not Checked";

        const lastIntegrityCheck =
            checksum?.last_checked_at || null;

        // Page title
        resourceTitle.textContent =
            resource.title || "Untitled Resource";

        document.title =
            `${resource.title || "Resource Details"} | Future Memory Library`;

        resourceDetails.innerHTML = "";

        // Resource information
        addDetail(resourceDetails, "Resource Title", resource.title);
        addDetail(resourceDetails, "Creator / Author", resource.creator);
        addDetail(resourceDetails, "Publication Year", resource.year);
        addDetail(resourceDetails, "Resource Type", resource.type);
        addDetail(resourceDetails, "File Format", resource.format);
        addDetail(resourceDetails, "Keywords", resource.keywords);
        addDetail(resourceDetails, "Description", resource.description);
        addDetail(resourceDetails, "Identifier", resource.identifier);

        // Metadata information
        addDetail(
            resourceDetails,
            "Metadata Notes",
            resource.metadata_notes
        );

        addDetail(
            resourceDetails,
            "Metadata Status",
            resource.metadata_status
        );

        // Preservation information
        addDetail(
            resourceDetails,
            "Preservation Notes",
            resource.preservation_notes
        );

        addDetail(
            resourceDetails,
            "Integrity Status",
            integrityStatus
        );

        addDetail(
            resourceDetails,
            "Last Integrity Check",
            lastIntegrityCheck
                ? new Date(lastIntegrityCheck).toLocaleString()
                : "Not checked yet"
        );

        // Checksum information
        addDetail(
            resourceDetails,
            "Checksum Algorithm",
            checksum?.algorithm
        );

        addDetail(
            resourceDetails,
            "Checksum",
            checksum?.checksum
        );

        // Date added
        addDetail(
            resourceDetails,
            "Date Added",
            resource.created_at
                ? new Date(resource.created_at).toLocaleString()
                : "Not provided"
        );

        console.log("Resource details loaded:", {
            resource,
            checksum,
            integrityStatus
        });

    } catch (error) {
        console.error("Unable to load resource:", error);
        showNotFound();
    }
}

function showNotFound() {
    resourceTitle.textContent = "Resource Not Found";
    resourceDetails.innerHTML = "";

    const message = document.createElement("p");
    message.textContent =
        "This resource could not be found in the collection.";

    resourceDetails.appendChild(message);
}

// Start
displayResource();
