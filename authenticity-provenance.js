
document.addEventListener("DOMContentLoaded", async () => {
    let supabase;
    let resources = [];
    let provenanceRecords = [];
    let provenanceHistory = [];
    let checksumRecords = [];
    let selectedResourceId = null;
    let currentUser = null;
    let isAdmin = false;

    const getClient = () => {
        const client = window.supabaseClient;

        if (!client) {
            throw new Error("Supabase client is not available. Check supabase-config.js.");
        }

        return client;
    };

    const waitForAdminAccess = async () => {
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        const { data, error } = await supabase.auth.getUser();

        if (error) throw error;

        if (!data.user) {
            throw new Error("Please log in to access this page.");
        }

        currentUser = data.user;

        return currentUser;
    };

    const requireAdmin = () => {
        const role = String(window.currentAdminRole || "").toLowerCase();

        if (role !== "admin" && role !== "administrator") {
            throw new Error("Only administrators can make changes.");
        }
    };

    const logActivity = async (action, resource, details, status = "Success") => {
        try {
            if (typeof window.logActivity === "function") {
                await window.logActivity({
                    action,
                    resource,
                    details,
                    status
                });
            }
        } catch (error) {
            console.error("Activity log error:", error);
        }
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

    const showMessage = (elementId, message, isError = false) => {
        const element = document.getElementById(elementId);

        if (!element) return;

        element.textContent = message;
        element.style.color = isError ? "#B42318" : "#1B6B4A";
    };

    const getSelectedResource = () => {
        return resources.find(resource =>
            String(resource.id) === String(selectedResourceId)
        );
    };

    const getProvenance = (resourceId) => {
        return provenanceRecords.find(record =>
            String(record.resource_id) === String(resourceId)
        ) || {};
    };

    // Get the checksum record for each resource
    const getChecksum = (resourceId) => {
        return checksumRecords.find(record =>
            String(record.resource_id) === String(resourceId)
        ) || {};
    };

    // Technical file integrity status
    const getIntegrityStatus = (resource) => {
        const record = getChecksum(resource.id);

        const status = String(record.integrity_status || "")
            .trim()
            .toLowerCase();

        if (status === "verified") return "verified";
        if (status === "needs review") return "review";

        return "pending";
    };

    const getIntegrityLabel = (status) => {
        const labels = {
            verified: "Verified",
            pending: "Not Checked",
            review: "Needs Review"
        };

        return labels[status] || "Not Checked";
    };

    // Authenticity review status
    const getStatus = (resource) => {
        const record = getProvenance(resource.id);
        return record.authenticity_status || "pending";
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

    const getResourceTitle = (resource) => {
        return resource.title || resource.name || "Untitled Resource";
    };

    const getResourceFormat = (resource) => {
        return resource.format || resource.type || "—";
    };

    const getResourceProvenancePayload = (resource, changes = {}) => {
        const existing = getProvenance(resource.id);

        return {
            resource_id: resource.id,

            authenticity_status:
                changes.authenticity_status ??
                existing.authenticity_status ??
                "pending",

            authenticity_notes:
                changes.authenticity_notes ??
                existing.authenticity_notes ??
                "",

            creator:
                changes.creator ??
                existing.creator ??
                "",

            source_institution:
                changes.source_institution ??
                existing.source_institution ??
                "",

            date_created:
                changes.date_created ??
                existing.date_created ??
                null,

            date_acquired:
                changes.date_acquired ??
                existing.date_acquired ??
                null,

            digitization_date:
                changes.digitization_date ??
                existing.digitization_date ??
                null,

            original_format:
                changes.original_format ??
                existing.original_format ??
                "",

            preservation_format:
                changes.preservation_format ??
                existing.preservation_format ??
                "",

            acquisition_method:
                changes.acquisition_method ??
                existing.acquisition_method ??
                "",

            updated_at: new Date().toISOString(),
            updated_by: currentUser.id
        };
    };

    const insertHistoryEvent = async (resourceId, type, date, description) => {
        const { error } = await supabase
            .from("provenance_history")
            .insert({
                resource_id: resourceId,
                event_type: type,
                event_date: date,
                description: description,
                recorded_by: currentUser.id
            });

        if (error) throw error;

        await loadHistory();
    };

    // Load resources
    const loadResources = async () => {
        const { data, error } = await supabase
            .from("resources")
            .select("*");

        if (error) throw error;

        resources = data || [];
    };

    // Load authenticity and provenance records
    const loadProvenance = async () => {
        const { data, error } = await supabase
            .from("resource_provenance")
            .select("*");

        if (error) throw error;

        provenanceRecords = data || [];
    };

    // Load technical integrity records from Hash Management
    const loadChecksums = async () => {
        const { data, error } = await supabase
            .from("preservation_checksums")
            .select("resource_id, integrity_status, checksum, last_checked_at");

        if (error) throw error;

        checksumRecords = data || [];
    };

    // Load provenance history
    const loadHistory = async () => {
        const { data, error } = await supabase
            .from("provenance_history")
            .select("*")
            .order("event_date", { ascending: false })
            .order("recorded_at", { ascending: false });

        if (error) throw error;

        provenanceHistory = data || [];
    };

    // Load all page data
    const loadPageData = async () => {
        await Promise.all([
            loadResources(),
            loadProvenance(),
            loadChecksums(),
            loadHistory()
        ]);

        updateOverview();
        renderResourceTable();
    };

    function updateOverview() {
        const total = resources.length;

        // These counters represent authenticity reviews only
        const verified = resources.filter(resource =>
            getStatus(resource) === "verified"
        ).length;

        const pending = resources.filter(resource =>
            getStatus(resource) !== "verified"
        ).length;

        const totalElement = document.getElementById("auth-total");
        const verifiedElement = document.getElementById("auth-verified");
        const pendingElement = document.getElementById("auth-pending");
        const countElement = document.getElementById("auth-resource-count");

        if (totalElement) totalElement.textContent = total;
        if (verifiedElement) verifiedElement.textContent = verified;
        if (pendingElement) pendingElement.textContent = pending;

        if (countElement) {
            countElement.textContent = `${total} Resources`;
        }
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
            const integrityStatus = getIntegrityStatus(resource);
            const provenance = getProvenance(resource.id);

            const provenanceAvailable = Boolean(
                provenance.creator ||
                provenance.source_institution ||
                provenance.acquisition_method
            );

            return `
                <tr>
                    <td>
                        <button
                            type="button"
                            class="auth-select-resource"
                            data-resource-id="${escapeHTML(resource.id)}">
                            ${escapeHTML(getResourceTitle(resource))}
                        </button>
                    </td>

                    <td>${escapeHTML(getResourceFormat(resource))}</td>

                    <td>
                        <div class="auth-status-group">
                            <div>
                                <small>Integrity</small>
                                <span class="auth-status ${getStatusClass(integrityStatus)}">
                                    ${getIntegrityLabel(integrityStatus)}
                                </span>
                            </div>

                            <div>
                                <small>Authenticity Review</small>
                                <span class="auth-status ${getStatusClass(status)}">
                                    ${getStatusLabel(status)}
                                </span>
                            </div>
                        </div>
                    </td>

                    <td>${provenanceAvailable ? "Recorded" : "Not Recorded"}</td>
                </tr>
            `;
        }).join("");

        tableBody.querySelectorAll(".auth-select-resource").forEach(button => {
            button.addEventListener("click", () => {
                selectedResourceId = button.dataset.resourceId;
                updateReviewForm();
                renderSelectedResource();
            });
        });
    }

    function createTools() {
        const tableSection = document.querySelector(".auth-section");

        if (!tableSection) return;

        const reviewSection = document.createElement("section");
        reviewSection.className = "auth-section";
        reviewSection.id = "auth-review-section";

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

                <textarea
                    id="auth-review-notes"
                    rows="4"
                    placeholder="Describe the review and the evidence examined..."
                    required></textarea>

                <button type="submit" class="auth-action-btn">
                    Save Review
                </button>

                <p id="auth-review-message" role="status"></p>
            </form>
        `;

        tableSection.after(reviewSection);

        const timelineSection = document
            .querySelector(".provenance-timeline")
            ?.closest(".auth-section");

        const eventSection = document.createElement("section");
        eventSection.className = "auth-section";
        eventSection.id = "auth-event-section";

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

                <textarea
                    id="auth-event-description"
                    rows="3"
                    placeholder="Describe what happened..."
                    required></textarea>

                <button type="submit" class="auth-action-btn">
                    Add Event
                </button>

                <p id="auth-event-message" role="status"></p>
            </form>
        `;

        if (timelineSection) {
            timelineSection.after(eventSection);
        } else {
            reviewSection.after(eventSection);
        }

        document.getElementById("auth-review-form")
            .addEventListener("submit", saveReview);

        document.getElementById("auth-event-form")
            .addEventListener("submit", addProvenanceEvent);

        if (!isAdmin) {
            reviewSection.hidden = true;
            eventSection.hidden = true;
        }
    }

    function updateReviewForm() {
        const resource = getSelectedResource();

        if (!resource) return;

        const record = getProvenance(resource.id);

        document.getElementById("auth-review-status").value =
            record.authenticity_status || "pending";

        document.getElementById("auth-review-notes").value =
            record.authenticity_notes || "";
    }

    function renderSelectedResource() {
        const resource = getSelectedResource();

        const recordSection = document.querySelector(".provenance-record");
        const recordHeading = document.querySelector(".auth-record-label");

        if (!resource) {
            if (recordSection) {
                recordSection.innerHTML =
                    "<p>No resource selected. Add a resource to view its provenance record.</p>";
            }

            renderTimeline(null);
            return;
        }

        const provenance = getProvenance(resource.id);
        const status = getStatus(resource);
        const integrityStatus = getIntegrityStatus(resource);
        const title = getResourceTitle(resource);

        if (recordHeading) {
            recordHeading.textContent = title;
        }

        if (recordSection) {
            recordSection.innerHTML = `
                <div class="provenance-record-header">
                    <div>
                        <span class="auth-eyebrow">RESOURCE DETAILS</span>

                        <h3>${escapeHTML(title)}</h3>

                        <p>
                            Digital Resource Identifier:
                            <strong>
                                ${escapeHTML(resource.identifier || resource.id)}
                            </strong>
                        </p>
                    </div>

                    <div class="auth-status-group">
                        <div>
                            <small>Integrity Status</small>
                            <span class="auth-status ${getStatusClass(integrityStatus)}">
                                ${getIntegrityLabel(integrityStatus)}
                            </span>
                        </div>

                        <div>
                            <small>Authenticity Review</small>
                            <span class="auth-status ${getStatusClass(status)}">
                                ${getStatusLabel(status)}
                            </span>
                        </div>
                    </div>
                </div>

                <div class="provenance-details-grid">
                    ${detail("Original Creator", provenance.creator)}
                    ${detail("Source Institution", provenance.source_institution)}
                    ${detail("Date Created", provenance.date_created)}
                    ${detail("Date Acquired", provenance.date_acquired)}
                    ${detail("Digitization Date", provenance.digitization_date)}
                    ${detail("Original Format", provenance.original_format)}
                    ${detail("Preservation Format", provenance.preservation_format)}
                    ${detail("Acquisition Method", provenance.acquisition_method)}
                    ${detail("Review Notes", provenance.authenticity_notes)}
                </div>

                ${
                    isAdmin
                    ? `
                        <button
                            type="button"
                            class="auth-action-btn"
                            id="edit-provenance">
                            Edit Provenance Details
                        </button>

                        <form id="provenance-form" hidden>
                            ${provenanceInput("creator", "Original Creator", provenance.creator)}
                            ${provenanceInput("sourceInstitution", "Source Institution", provenance.source_institution)}
                            ${provenanceInput("dateCreated", "Date Created", provenance.date_created, "date")}
                            ${provenanceInput("dateAcquired", "Date Acquired", provenance.date_acquired, "date")}
                            ${provenanceInput("digitizationDate", "Digitization Date", provenance.digitization_date, "date")}
                            ${provenanceInput("originalFormat", "Original Format", provenance.original_format)}
                            ${provenanceInput("preservationFormat", "Preservation Format", provenance.preservation_format)}
                            ${provenanceInput("acquisitionMethod", "Acquisition Method", provenance.acquisition_method)}

                            <button type="submit" class="auth-action-btn">
                                Save Provenance
                            </button>

                            <p id="provenance-message" role="status"></p>
                        </form>
                    `
                    : ""
                }
            `;

            if (isAdmin) {
                document.getElementById("edit-provenance")
                    .addEventListener("click", () => {
                        document.getElementById("provenance-form").hidden = false;
                    });

                document.getElementById("provenance-form")
                    .addEventListener("submit", saveProvenance);
            }
        }

        updateReviewForm();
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
            <label for="provenance-${name}">
                ${escapeHTML(label)}
            </label>

            <input
                type="${type}"
                id="provenance-${name}"
                name="${name}"
                value="${escapeHTML(value || "")}">
        `;
    }

    async function saveReview(event) {
        event.preventDefault();

        const resource = getSelectedResource();

        if (!resource) {
            showMessage(
                "auth-review-message",
                "Select a resource from the table first.",
                true
            );
            return;
        }

        try {
            requireAdmin();

            const status = document.getElementById("auth-review-status").value;
            const notes = document.getElementById("auth-review-notes").value.trim();

            const payload = getResourceProvenancePayload(resource, {
                authenticity_status: status,
                authenticity_notes: notes
            });

            const { error } = await supabase
                .from("resource_provenance")
                .upsert(payload, { onConflict: "resource_id" });

            if (error) throw error;

            const today = new Date().toISOString().slice(0, 10);

            await insertHistoryEvent(
                resource.id,
                "Authenticity Review",
                today,
                `Review result: ${getStatusLabel(status)}. ${notes}`
            );

            await logActivity(
                "Authenticity Review",
                getResourceTitle(resource),
                `Review result: ${getStatusLabel(status)}. ${notes}`,
                "Success"
            );

            await loadProvenance();

            updateOverview();
            renderResourceTable();
            renderSelectedResource();

            showMessage(
                "auth-review-message",
                "Authenticity review saved successfully."
            );

        } catch (error) {
            console.error("Save review error:", error);

            await logActivity(
                "Authenticity Review",
                getResourceTitle(resource),
                error.message,
                "Failed"
            );

            showMessage(
                "auth-review-message",
                error.message || "Could not save authenticity review.",
                true
            );
        }
    }

    async function saveProvenance(event) {
        event.preventDefault();

        const resource = getSelectedResource();

        if (!resource) return;

        try {
            requireAdmin();

            const formData = new FormData(event.currentTarget);

            const dateValue = (key) => {
                const value = formData.get(key);
                return value ? String(value).trim() : null;
            };

            const payload = getResourceProvenancePayload(resource, {
                creator: String(formData.get("creator") || "").trim(),
                source_institution: String(formData.get("sourceInstitution") || "").trim(),
                date_created: dateValue("dateCreated"),
                date_acquired: dateValue("dateAcquired"),
                digitization_date: dateValue("digitizationDate"),
                original_format: String(formData.get("originalFormat") || "").trim(),
                preservation_format: String(formData.get("preservationFormat") || "").trim(),
                acquisition_method: String(formData.get("acquisitionMethod") || "").trim()
            });

            const { error } = await supabase
                .from("resource_provenance")
                .upsert(payload, { onConflict: "resource_id" });

            if (error) throw error;

            const today = new Date().toISOString().slice(0, 10);

            await insertHistoryEvent(
                resource.id,
                "Provenance Details Updated",
                today,
                "The provenance record was updated."
            );

            await logActivity(
                "Provenance Details Updated",
                getResourceTitle(resource),
                "The provenance record was updated.",
                "Success"
            );

            await loadProvenance();

            updateOverview();
            renderResourceTable();
            renderSelectedResource();

            showMessage(
                "provenance-message",
                "Provenance details saved successfully."
            );

        } catch (error) {
            console.error("Save provenance error:", error);

            await logActivity(
                "Provenance Details Updated",
                getResourceTitle(resource),
                error.message,
                "Failed"
            );

            showMessage(
                "provenance-message",
                error.message || "Could not save provenance details.",
                true
            );
        }
    }

    async function addProvenanceEvent(event) {
        event.preventDefault();

        const resource = getSelectedResource();

        if (!resource) {
            showMessage(
                "auth-event-message",
                "Select a resource from the table first.",
                true
            );
            return;
        }

        try {
            requireAdmin();

            const type = document.getElementById("auth-event-type").value;
            const date = document.getElementById("auth-event-date").value;
            const description = document
                .getElementById("auth-event-description")
                .value.trim();

            if (!date || !description) {
                throw new Error("Please complete all event fields.");
            }

            await insertHistoryEvent(
                resource.id,
                type,
                date,
                description
            );

            await logActivity(
                "Provenance Event Added",
                getResourceTitle(resource),
                `${type}: ${description}`,
                "Success"
            );

            document.getElementById("auth-event-form").reset();

            renderTimeline(resource);

            showMessage(
                "auth-event-message",
                "Provenance event added successfully."
            );

        } catch (error) {
            console.error("Add provenance event error:", error);

            await logActivity(
                "Provenance Event Added",
                getResourceTitle(resource),
                error.message,
                "Failed"
            );

            showMessage(
                "auth-event-message",
                error.message || "Could not add provenance event.",
                true
            );
        }
    }

    function renderTimeline(resource) {
        const timeline = document.querySelector(".provenance-timeline");

        if (!timeline) return;

        if (!resource) {
            timeline.innerHTML =
                "<p>No provenance events available.</p>";
            return;
        }

        const history = provenanceHistory
            .filter(item =>
                String(item.resource_id) === String(resource.id)
            )
            .sort((a, b) => {
                return new Date(b.event_date) - new Date(a.event_date);
            });

        if (history.length === 0) {
            timeline.innerHTML =
                "<p>No provenance events recorded for this resource.</p>";
            return;
        }

        timeline.innerHTML = history.map(item => `
            <article class="timeline-item">
                <div class="timeline-marker"></div>

                <div class="timeline-content">
                    <span class="timeline-date">
                        ${escapeHTML(item.event_date)}
                    </span>

                    <h3>${escapeHTML(item.event_type)}</h3>

                    <p>${escapeHTML(item.description)}</p>
                </div>
            </article>
        `).join("");
    }

    async function initialize() {
        try {
            supabase = getClient();

            await waitForAdminAccess();

            const role = String(window.currentAdminRole || "").toLowerCase();
            isAdmin = role === "admin" || role === "administrator";

            await loadPageData();

            createTools();

            if (resources.length > 0) {
                selectedResourceId = resources[0].id;
                renderSelectedResource();
            } else {
                renderSelectedResource();
            }

        } catch (error) {
            console.error("Authenticity page initialization error:", error);

            const tableBody = document.getElementById("auth-table-body");

            if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="4">
                            Could not load authenticity data:
                            ${escapeHTML(error.message)}
                        </td>
                    </tr>
                `;
            }

            const recordSection = document.querySelector(".provenance-record");

            if (recordSection) {
                recordSection.innerHTML = `
                    <p>Could not load provenance records.</p>
                `;
            }

            const timeline = document.querySelector(".provenance-timeline");

            if (timeline) {
                timeline.innerHTML = `
                    <p>Could not load provenance history.</p>
                `;
            }
        }
    }

    await initialize();
});
