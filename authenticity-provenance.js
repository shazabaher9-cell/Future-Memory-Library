document.addEventListener("DOMContentLoaded", () => {
    const STORAGE_KEY = "futureMemoryLibraryResources";
    const HISTORY_KEY = "futureMemoryLibraryProvenanceHistory";

    let resources = [];
    let selectedResourceId = null;

    const getResources = () => {
        try {
            const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    };

    const saveResources = () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(resources));
    };

    const getHistory = () => {
        try {
            const data = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
            return Array.isArray(data) ? data : [];
        } catch {
            return [];
        }
    };

    const saveHistory = (history) => {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    };

    const escapeHTML = (value) => {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    };

    const getSelectedResource = () => {
        return resources.find(resource =>
            String(resource.id) === String(selectedResourceId)
        );
    };

    const getStatus = (resource) => {
        return resource.authenticityStatus || "pending";
    };

    const getStatusLabel = (status) => {
        const labels = {
            verified: "Verified",
            pending: "Pending",
            review: "Needs Review"
        };

        return labels[status] || "Pending";
    };

    const getStatusClass = (status) => {
        const classes = {
            verified: "status-verified",
            pending: "status-pending",
            review: "status-review"
        };

        return classes[status] || "status-pending";
    };

    function updateOverview() {
        const total = resources.length;

        const verified = resources.filter(resource =>
            getStatus(resource) === "verified"
        ).length;

        const pending = resources.filter(resource =>
            getStatus(resource) !== "verified"
        ).length;

        document.getElementById("auth-total").textContent = total;
        document.getElementById("auth-verified").textContent = verified;
        document.getElementById("auth-pending").textContent = pending;

        document.getElementById("auth-resource-count").textContent =
            `${total} Resources`;
    }

    function renderResourceTable() {
        const tableBody = document.getElementById("auth-table-body");

        if (!tableBody) return;

        if (resources.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="4">No resources have been added yet.</td>
                </tr>
            `;
            return;
        }

        tableBody.innerHTML = resources.map(resource => {
            const status = getStatus(resource);
            const provenance = resource.provenance || {};
            const provenanceAvailable = Boolean(
                provenance.creator ||
                provenance.sourceInstitution ||
                provenance.acquisitionMethod
            );

            return `
                <tr>
                    <td>
                        <button
                            type="button"
                            class="auth-select-resource"
                            data-resource-id="${escapeHTML(resource.id)}">
                            ${escapeHTML(resource.title || "Untitled Resource")}
                        </button>
                    </td>
                    <td>${escapeHTML(resource.format || resource.type || "—")}</td>
                    <td>
                        <span class="auth-status ${getStatusClass(status)}">
                            ${getStatusLabel(status)}
                        </span>
                    </td>
                    <td>${provenanceAvailable ? "Recorded" : "Not Recorded"}</td>
                </tr>
            `;
        }).join("");

        tableBody.querySelectorAll(".auth-select-resource").forEach(button => {
           button.addEventListener("click", () => {
    selectedResourceId = button.dataset.resourceId;

    const resource = getSelectedResource();

    document.getElementById("auth-review-status").value =
        getStatus(resource);

    document.getElementById("auth-review-notes").value =
        resource.authenticityNotes || "";

    renderSelectedResource();
});
        });
    }

    function createTools() {
        const tableSection = document.querySelector(".auth-section");

        if (!tableSection) return;

        const reviewSection = document.createElement("section");
        reviewSection.className = "auth-section";
        reviewSection.innerHTML = `
            <div class="auth-section-heading">
                <div>
                    <h2>Authenticity Review</h2>
                    <p>Record the result and evidence of a resource authenticity review.</p>
                </div>
            </div>

            <form id="auth-review-form">
                <label for="auth-review-status">Review Result</label>
                <select id="auth-review-status" required>
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="review">Needs Review</option>
                </select>

                <label for="auth-review-notes">Review Notes</label>
                <textarea id="auth-review-notes" rows="4"
                    placeholder="Describe the review and the evidence examined..."
                    required></textarea>

                <button type="submit" class="auth-action-btn">
                    Save Review
                </button>
                <p id="auth-review-message" role="status"></p>
            </form>
        `;

        tableSection.after(reviewSection);

        const provenanceSection = document.querySelectorAll(".auth-section")[2];

        const eventSection = document.createElement("section");
        eventSection.className = "auth-section";
        eventSection.innerHTML = `
            <div class="auth-section-heading">
                <div>
                    <h2>Add Provenance Event</h2>
                    <p>Record a new event in the resource history.</p>
                </div>
            </div>

            <form id="auth-event-form">
                <label for="auth-event-type">Event Type</label>
                <select id="auth-event-type" required>
                    <option value="Resource Created">Resource Created</option>
                    <option value="Resource Acquired">Resource Acquired</option>
                    <option value="Digitization">Digitization</option>
                    <option value="Format Migration">Format Migration</option>
                    <option value="Preservation">Preservation</option>
                    <option value="Authenticity Review">Authenticity Review</option>
                    <option value="Other">Other</option>
                </select>

                <label for="auth-event-date">Event Date</label>
                <input type="date" id="auth-event-date" required>

                <label for="auth-event-description">Event Description</label>
                <textarea id="auth-event-description" rows="3"
                    placeholder="Describe what happened..."
                    required></textarea>

                <button type="submit" class="auth-action-btn">
                    Add Event
                </button>
                <p id="auth-event-message" role="status"></p>
            </form>
        `;

        if (provenanceSection) {
            provenanceSection.after(eventSection);
        } else {
            reviewSection.after(eventSection);
        }

        document.getElementById("auth-review-form")
            .addEventListener("submit", saveReview);
            document.getElementById("auth-event-form")
            .addEventListener("submit", addProvenanceEvent);
    }

    function renderSelectedResource() {
        const resource = getSelectedResource();

        if (!resource) return;

        const provenance = resource.provenance || {};

        const recordSection = document.querySelector(".provenance-record");
        const recordHeading = document.querySelector(".auth-record-label");

        if (recordHeading) {
            recordHeading.textContent = resource.title || "Selected Resource";
        }

        if (recordSection) {
            recordSection.innerHTML = `
                <div class="provenance-record-header">
                    <div>
                        <span class="auth-eyebrow">RESOURCE DETAILS</span>
                        <h3>${escapeHTML(resource.title || "Untitled Resource")}</h3>
                        <p>Digital Resource Identifier:
                            <strong>${escapeHTML(resource.identifier || resource.id)}</strong>
                        </p>
                    </div>
                    <span class="auth-status ${getStatusClass(getStatus(resource))}">
                        ${getStatusLabel(getStatus(resource))}
                    </span>
                </div>

                <div class="provenance-details-grid">
                    ${detail("Original Creator", provenance.creator)}
                    ${detail("Source Institution", provenance.sourceInstitution)}
                    ${detail("Date Created", provenance.dateCreated)}
                    ${detail("Date Acquired", provenance.dateAcquired)}
                    ${detail("Digitization Date", provenance.digitizationDate)}
                    ${detail("Original Format", provenance.originalFormat)}
                    ${detail("Preservation Format", provenance.preservationFormat)}
                    ${detail("Acquisition Method", provenance.acquisitionMethod)}
                    ${detail("Review Notes", resource.authenticityNotes)}
                </div>

                <button type="button" class="auth-action-btn" id="edit-provenance">
                    Edit Provenance Details
                </button>

                <form id="provenance-form" hidden>
                    ${provenanceInput("creator", "Original Creator", provenance.creator)}
                    ${provenanceInput("sourceInstitution", "Source Institution", provenance.sourceInstitution)}
                    ${provenanceInput("dateCreated", "Date Created", provenance.dateCreated, "date")}
                    ${provenanceInput("dateAcquired", "Date Acquired", provenance.dateAcquired, "date")}
                    ${provenanceInput("digitizationDate", "Digitization Date", provenance.digitizationDate, "date")}
                    ${provenanceInput("originalFormat", "Original Format", provenance.originalFormat)}
                    ${provenanceInput("preservationFormat", "Preservation Format", provenance.preservationFormat)}
                    ${provenanceInput("acquisitionMethod", "Acquisition Method", provenance.acquisitionMethod)}

                    <button type="submit" class="auth-action-btn">Save Provenance</button>
                    <p id="provenance-message" role="status"></p>
                </form>
            `;

            document.getElementById("edit-provenance")
                .addEventListener("click", () => {
                    document.getElementById("provenance-form").hidden = false;
                });

            document.getElementById("provenance-form")
                .addEventListener("submit", saveProvenance);
        }

        renderTimeline(resource);
    }

    function detail(label, value) {
        return `
            <div class="provenance-details">
                <span>${escapeHTML(label)}</span>
                <strong>${escapeHTML(value || "Not recorded")}</strong>
            </div>
        `;
    }
    function provenanceInput(name, label, value, type = "text") {
        return `
            <label for="provenance-${name}">${escapeHTML(label)}</label>
            <input
                type="${type}"
                id="provenance-${name}"
                name="${name}"
                value="${escapeHTML(value || "")}">
        `;
    }

    function saveReview(event) {
        event.preventDefault();

        const resource = getSelectedResource();
        const message = document.getElementById("auth-review-message");

        if (!resource) {
            message.textContent = "Select a resource from the table first.";
            return;
        }

        const status = document.getElementById("auth-review-status").value;
        const notes = document.getElementById("auth-review-notes").value.trim();

        resource.authenticityStatus = status;
        resource.authenticityNotes = notes;

        saveResources();

        addHistoryEvent(
            resource.id,
            "Authenticity Review",
            new Date().toISOString().slice(0, 10),
            `Review result: ${getStatusLabel(status)}. ${notes}`
        );

        message.textContent = "Authenticity review saved successfully.";

        refreshPageData();
        renderSelectedResource();
    }

    function saveProvenance(event) {
        event.preventDefault();

        const resource = getSelectedResource();
        if (!resource) return;

        const form = event.currentTarget;
        const formData = new FormData(form);

        resource.provenance = resource.provenance || {};

        for (const [key, value] of formData.entries()) {
            resource.provenance[key] = value.trim();
        }

        saveResources();

        addHistoryEvent(
            resource.id,
            "Provenance Details Updated",
            new Date().toISOString().slice(0, 10),
            "The provenance record was updated."
        );

        refreshPageData();
renderSelectedResource();

const message = document.getElementById("provenance-message");

if (message) {
    message.textContent = "Provenance details saved successfully.";
}
    }

    function addProvenanceEvent(event) {
        event.preventDefault();

        const resource = getSelectedResource();
        const message = document.getElementById("auth-event-message");

        if (!resource) {
            message.textContent = "Select a resource from the table first.";
            return;
        }

        const type = document.getElementById("auth-event-type").value;
        const date = document.getElementById("auth-event-date").value;
        const description = document.getElementById("auth-event-description").value.trim();

        addHistoryEvent(resource.id, type, date, description);

        message.textContent = "Provenance event added successfully.";

        document.getElementById("auth-event-form").reset();
        renderTimeline(resource);
    }

    function addHistoryEvent(resourceId, type, date, description) {
        const history = getHistory();

        history.push({
            id: Date.now().toString(),
            resourceId: resourceId,
            type: type,
            date: date,
            description: description,
            recordedAt: new Date().toISOString()
        });

        saveHistory(history);
    }

    function renderTimeline(resource) {
        const timeline = document.querySelector(".provenance-timeline");

        if (!timeline) return;

        const history = getHistory()
            .filter(item => String(item.resourceId) === String(resource.id))
            .sort((a, b) => new Date(a.date) - new Date(b.date));

        if (history.length === 0) {
            timeline.innerHTML = "<p>No provenance events recorded for this resource.</p>";
            return;
        }
        timeline.innerHTML = history.map(item => `
            <article class="timeline-item">
                <div class="timeline-marker"></div>
                <div class="timeline-content">
                    <span class="timeline-date">${escapeHTML(item.date)}</span>
                    <h3>${escapeHTML(item.type)}</h3>
                    <p>${escapeHTML(item.description)}</p>
                </div>
            </article>
        `).join("");
    }

    function refreshPageData() {
        resources = getResources();
        updateOverview();
        renderResourceTable();
    }

    function initialize() {
    resources = getResources();

    createTools();
    refreshPageData();

    const firstResource = resources[0];

    if (firstResource) {
        selectedResourceId = firstResource.id;
        renderSelectedResource();

        document.getElementById("auth-review-status").value =
            getStatus(firstResource);

        document.getElementById("auth-review-notes").value =
            firstResource.authenticityNotes || "";
    } else {
        const recordSection = document.querySelector(".provenance-record");
        const timeline = document.querySelector(".provenance-timeline");

        if (recordSection) {
            recordSection.innerHTML =
                "<p>No resource selected. Add a resource to view its provenance record.</p>";
        }

        if (timeline) {
            timeline.innerHTML =
                "<p>No provenance events available.</p>";
        }
    }
}
initialize();
});