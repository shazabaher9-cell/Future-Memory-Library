
// ==========================================
// DASHBOARD CONFIGURATION
// ==========================================

function formatDashboardDate(value) {
    if (!value) return "Date unavailable";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function createCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value ?? "—";
    row.appendChild(cell);
    return cell;
}

// ==========================================
// RESOURCE PRESERVATION STATUS
// ==========================================

function getResourceStatus(resource) {
    const status = String(
        resource.integrity_status ||
        resource.preservation_status ||
        "Not Checked"
    ).trim().toLowerCase();

    if (status === "verified") return "Verified";

    if (
        status === "needs review" ||
        status === "needs_review"
    ) {
        return "Needs Review";
    }

    return "Not Checked";
}

// ==========================================
// RECENT RESOURCES
// ==========================================

function renderDashboardResources(resources) {
    const tableBody = document.getElementById("dashboard-resources-body");
    const emptyState = document.getElementById("dashboard-resources-empty");

    if (!tableBody || !emptyState) return;

    tableBody.innerHTML = "";

    const recentResources = [...resources]
        .sort((a, b) => {
            return new Date(b.created_at || 0) -
                   new Date(a.created_at || 0);
        })
        .slice(0, 5);

    if (recentResources.length === 0) {
        emptyState.hidden = false;
        return;
    }

    emptyState.hidden = true;

    recentResources.forEach(resource => {
        const row = document.createElement("tr");

        createCell(row, resource.title);
        createCell(row, resource.creator);
        createCell(row, resource.type);
        createCell(row, resource.format);

        const statusCell = document.createElement("td");
        const status = getResourceStatus(resource);
        const badge = document.createElement("span");

        badge.className = "dashboard-status";

        if (status === "Verified") {
            badge.classList.add("verified");
        } else if (status === "Needs Review") {
            badge.classList.add("review");
        } else {
            badge.classList.add("unchecked");
        }

        badge.textContent = status;

        statusCell.appendChild(badge);
        row.appendChild(statusCell);

        tableBody.appendChild(row);
    });
}

// ==========================================
// PRESERVATION OVERVIEW
// ==========================================

function renderPreservationOverview(resources) {
    const verified = resources.filter(
        resource => getResourceStatus(resource) === "Verified"
    ).length;

    const review = resources.filter(
        resource => getResourceStatus(resource) === "Needs Review"
    ).length;

    const unchecked = resources.length - verified - review;

    document.getElementById("dashboard-preservation-total").textContent =
        resources.length;

    document.getElementById("dashboard-preservation-verified").textContent =
        verified;

    document.getElementById("dashboard-preservation-review").textContent =
        review;

    document.getElementById("dashboard-preservation-unchecked").textContent =
        unchecked;
}

// ==========================================
// RECENT ACTIVITIES
// ==========================================

function renderRecentActivities(activities) {
    const container = document.getElementById("dashboard-activities-list");
    const emptyState = document.getElementById("dashboard-activities-empty");

    if (!container || !emptyState) return;

    container.innerHTML = "";

    if (!activities || activities.length === 0) {
        emptyState.hidden = false;
        return;
    }

    emptyState.hidden = true;

    activities.forEach(activity => {
        const item = document.createElement("article");
        item.className = "dashboard-activity";

        const information = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = activity.action || "Activity";

        const description = document.createElement("span");

        const resourceName = activity.resource || "System";
        const userName = activity.user_name || "Unknown user";

        description.textContent =
            `${resourceName} · ${userName}`;

        information.append(title, description);

        if (activity.details) {
            const details = document.createElement("span");
            details.textContent = activity.details;
            information.appendChild(details);
        }

        const date = document.createElement("time");
        date.textContent = formatDashboardDate(activity.created_at);

        item.append(information, date);
        container.appendChild(item);
    });
}

// ==========================================
// LOAD RECENT ACTIVITIES FROM SUPABASE
// ==========================================

async function loadDashboardActivities() {
    const container = document.getElementById("dashboard-activities-list");
    const emptyState = document.getElementById("dashboard-activities-empty");
    const activityCounter = document.getElementById("dashboard-activities");

    try {
        const { data, error, count } = await window.supabaseClient
            .from("activity_logs")
            .select(
                "id, action, user_name, resource, details, status, created_at",
                { count: "exact" }
            )
            .order("created_at", { ascending: false })
            .limit(5);

        if (error) throw error;

        const activities = data || [];

        if (activityCounter) {
            activityCounter.textContent = count ?? activities.length;
        }

        renderRecentActivities(activities);

        console.log("Dashboard activities loaded:", activities);

    } catch (error) {
        console.error("Unable to load dashboard activities:", error);

        if (activityCounter) {
            activityCounter.textContent = "—";
        }

        if (container) {
            container.innerHTML = "";

            const message = document.createElement("p");
            message.textContent =
                "Unable to load recent activities. Please try again.";

            container.appendChild(message);
        }

        if (emptyState) {
            emptyState.hidden = true;
        }
    }
}

// ==========================================
// LOAD DASHBOARD RESOURCES + CHECKSUMS
// ==========================================

async function loadDashboardResources() {
    const tableBody = document.getElementById("dashboard-resources-body");

    try {
        const [
            resourcesResult,
            checksumsResult
        ] = await Promise.all([

            window.supabaseClient
                .from("resources")
                .select("*"),

            window.supabaseClient
                .from("preservation_checksums")
                .select("resource_id, integrity_status, last_checked_at")

        ]);

        if (resourcesResult.error) {
            throw resourcesResult.error;
        }

        if (checksumsResult.error) {
            throw checksumsResult.error;
        }

        const resourceList = resourcesResult.data || [];
        const checksumList = checksumsResult.data || [];

        // Connect each checksum record to its resource
        const checksumsMap = new Map(
            checksumList.map(record => [
                String(record.resource_id),
                record
            ])
        );

        const resourcesWithStatus = resourceList.map(resource => {
            const checksum = checksumsMap.get(
                String(resource.id)
            );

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

        const verified = resourcesWithStatus.filter(
            resource => getResourceStatus(resource) === "Verified"
        ).length;

        const review = resourcesWithStatus.filter(
            resource => getResourceStatus(resource) === "Needs Review"
        ).length;

        const totalElement = document.getElementById("dashboard-total");
        const verifiedElement = document.getElementById("dashboard-verified");
        const reviewElement = document.getElementById("dashboard-review");

        if (totalElement) {
            totalElement.textContent = resourcesWithStatus.length;
        }

        if (verifiedElement) {
            verifiedElement.textContent = verified;
        }

        if (reviewElement) {
            reviewElement.textContent = review;
        }

        renderDashboardResources(resourcesWithStatus);
        renderPreservationOverview(resourcesWithStatus);

        console.log(
            "Dashboard resources with preservation status:",
            resourcesWithStatus
        );

    } catch (error) {
        console.error("Unable to load dashboard resources:", error);

        if (tableBody) {
            tableBody.innerHTML = "";

            const row = document.createElement("tr");
            const cell = document.createElement("td");

            cell.colSpan = 5;
            cell.textContent =
                "Unable to load resources. Please try again.";

            row.appendChild(cell);
            tableBody.appendChild(row);
        }
    }
}

// ==========================================
// DASHBOARD INITIALIZATION
// ==========================================

async function updateDashboard() {
    await loadDashboardResources();
    await loadDashboardActivities();
}

async function initializeDashboard() {
    try {
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        const role = String(window.currentAdminRole || "").toLowerCase();

        if (role === "admin" || role === "administrator" || role === "viewer") {
            await updateDashboard();
        }

    } catch (error) {
        console.error(
            "Dashboard access initialization failed:",
            error
        );
    }
}

initializeDashboard();
