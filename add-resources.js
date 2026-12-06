
const resourceForm = document.getElementById("resource-form");
const formStatus = document.getElementById("form-status");
const formAlert = document.getElementById("form-alert");

const urlParams = new URLSearchParams(window.location.search);
const editingResourceId = urlParams.get("id");

let formAlertTimer;

function showFormAlert(message, type) {
    formAlert.textContent = message;
    formAlert.className = `form-alert ${type}`;
    formAlert.hidden = false;

    clearTimeout(formAlertTimer);

    formAlertTimer = setTimeout(() => {
        formAlert.hidden = true;
    }, 5000);
}

const requiredFields = [
    document.getElementById("f-title"),
    document.getElementById("f-creator"),
    document.getElementById("f-year"),
    document.getElementById("f-type"),
    document.getElementById("f-format")
];

function showFieldError(field, message) {
    field.classList.add("is-invalid");
    field.setAttribute("aria-invalid", "true");

    const fieldContainer = field.closest(".field");
    let errorMessage = fieldContainer.querySelector(".field-error");

    if (!errorMessage) {
        errorMessage = document.createElement("span");
        errorMessage.className = "field-error";
        fieldContainer.appendChild(errorMessage);
    }

    errorMessage.textContent = message;
}

function clearFieldError(field) {
    field.classList.remove("is-invalid");
    field.removeAttribute("aria-invalid");

    const fieldContainer = field.closest(".field");
    const errorMessage = fieldContainer.querySelector(".field-error");

    if (errorMessage) {
        errorMessage.remove();
    }
}

function validateForm() {
    let isValid = true;

    requiredFields.forEach((field) => {
        clearFieldError(field);

        if (!field.value.trim()) {
            showFieldError(field, "This field is required.");
            isValid = false;
        }
    });

    const yearField = document.getElementById("f-year");
    const year = Number(yearField.value);

    if (
        yearField.value.trim() &&
        (year < 1000 || year > 2100)
    ) {
        showFieldError(
            yearField,
            "Enter a year between 1000 and 2100."
        );
        isValid = false;
    }

    return isValid;
}

requiredFields.forEach((field) => {
    field.addEventListener("input", () => clearFieldError(field));
    field.addEventListener("change", () => clearFieldError(field));
});

// Load existing resource when editing
async function loadResourceForEditing() {
    if (!editingResourceId) return;

    const { data, error } = await supabaseClient
        .from("resources")
        .select("*")
        .eq("id", editingResourceId)
        .single();

    if (error) {
        console.error("Unable to load resource:", error);
        showFormAlert("Unable to load this resource.", "error");
        return;
    }

    document.getElementById("f-title").value = data.title || "";
    document.getElementById("f-creator").value = data.creator || "";
    document.getElementById("f-year").value = data.year || "";
    document.getElementById("f-type").value = data.type || "";
    document.getElementById("f-format").value = data.format || "";
    document.getElementById("f-keywords").value = data.keywords || "";
    document.getElementById("f-desc").value = data.description || "";
    document.getElementById("f-id").value = data.identifier || "";
    document.getElementById("f-meta").value = data.metadata_notes || "";
    document.getElementById("f-pres").value = data.preservation_notes || "";

    console.log("Resource loaded for editing:", data);
}

loadResourceForEditing();

// Save new resource or update existing resource
resourceForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    formAlert.hidden = true;
    formStatus.textContent = "";

    if (!validateForm()) {
        showFormAlert(
            "Please complete all required fields before saving.",
            "error"
        );
        return;
    }

    const resourceData = {
        title: document.getElementById("f-title").value.trim(),
        creator: document.getElementById("f-creator").value.trim(),
        year: Number(document.getElementById("f-year").value),
        type: document.getElementById("f-type").value,
        format: document.getElementById("f-format").value,
        keywords: document.getElementById("f-keywords").value.trim(),
        description: document.getElementById("f-desc").value.trim(),
        identifier: document.getElementById("f-id").value.trim(),
        metadata_notes: document.getElementById("f-meta").value.trim(),
        preservation_notes: document.getElementById("f-pres").value.trim()
    };

    const submitButton = resourceForm.querySelector(
        'button[type="submit"]'
    );

    if (submitButton) submitButton.disabled = true;

    try {
        let result;

        if (editingResourceId) {
            result = await supabaseClient
                .from("resources")
                .update(resourceData)
                .eq("id", editingResourceId)
                .select()
                .single();
        } else {
            result = await supabaseClient
    .from("resources")
    .insert({
    ...resourceData,
    integrity_status: "Not Checked",
    metadata_status: "Incomplete"
})
.select()
.single();
        }

        if (result.error) {
            throw result.error;
        }

        const savedResource = result.data || resourceData;

        if (typeof window.logActivity === "function") {
    await window.logActivity({
        action: editingResourceId
            ? "Resource Updated"
            : "Resource Added",
        resource: savedResource.title,
        details: editingResourceId
            ? "A digital resource was updated."
            : "A new digital resource was added to the collection.",
        status: "Success"
    });
}

        showFormAlert(
            editingResourceId
                ? "Resource updated successfully!"
                : "Resource saved successfully!",
            "success"
        );

        formStatus.textContent = "Saved successfully!";

        if (!editingResourceId) {
            resourceForm.reset();
        }

        requiredFields.forEach(clearFieldError);

        console.log("Saved resource:", savedResource);

    } catch (error) {
        console.error("Unable to save resource:", error);
if (typeof window.logActivity === "function") {
    await window.logActivity({
        action: editingResourceId
            ? "Resource Update Failed"
            : "Resource Addition Failed",
        resource: document.getElementById("f-title").value.trim() || "Unknown resource",
        details: error.message || "The resource could not be saved.",
        status: "Failed"
    });
}
        showFormAlert(
            error.message || "Unable to save this resource. Please try again.",
            "error"
        );

    } finally {
        if (submitButton) submitButton.disabled = false;
    }
});
