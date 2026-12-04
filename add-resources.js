const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";

const resourceForm = document.getElementById("resource-form");
const formStatus = document.getElementById("form-status");
const formAlert = document.getElementById("form-alert");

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
function getSavedResources() {
    try {
        const savedResources = localStorage.getItem(RESOURCE_STORAGE_KEY);

        return savedResources ? JSON.parse(savedResources) : [];
    } catch (error) {
        console.error("Unable to read saved resources:", error);
        return [];
    }
}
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
        showFieldError(yearField, "Enter a year between 1000 and 2100.");
        isValid = false;
    }

    return isValid;
}
requiredFields.forEach((field) => {
    field.addEventListener("input", () => clearFieldError(field));
    field.addEventListener("change", () => clearFieldError(field));
});
resourceForm.addEventListener("submit", (event) => {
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

    const newResource = {
        id: crypto.randomUUID(),
        title: document.getElementById("f-title").value.trim(),
        creator: document.getElementById("f-creator").value.trim(),
        year: document.getElementById("f-year").value,
        type: document.getElementById("f-type").value,
        format: document.getElementById("f-format").value,
        keywords: document.getElementById("f-keywords").value.trim(),
        description: document.getElementById("f-desc").value.trim(),
        identifier: document.getElementById("f-id").value.trim(),
        metadataNotes: document.getElementById("f-meta").value.trim(),
        preservationNotes: document.getElementById("f-pres").value.trim(),
        integrityStatus: "Not Checked",
        metadataStatus: "Incomplete",
        createdAt: new Date().toISOString()
    };

    const savedResources = getSavedResources();

    savedResources.push(newResource);

        try {
        localStorage.setItem(
            RESOURCE_STORAGE_KEY,
            JSON.stringify(savedResources)
        );

        if (typeof window.logActivity === "function") {
            window.logActivity({
                action: "Resource Added",
                resource: newResource.title,
                details: "A new digital resource was added to the collection.",
                status: "Success"
            });
        }

        showFormAlert(
            "Resource saved successfully!",
            "success"
        );

        resourceForm.reset();

        requiredFields.forEach(clearFieldError);

    } catch (error) {
        console.error("Unable to save resource:", error);

        showFormAlert(
            "Unable to save this resource. Please try again.",
            "error"
        );
    }
});
