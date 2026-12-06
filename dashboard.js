
// ==========================================
// DASHBOARD CONFIGURATION
// ==========================================

// Format dates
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

// Create table cells
function createCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value ?? "—";
    row.appendChild(cell);
    return cell;
}

// Get resource preservation status
function getResourceStatus(resource) {
    const status =
        resource.integrity_status ||
        resource.preservation_status ||
        "Not Checked";

    if (status === "Verified") return "Verified";
    if (status === "Needs Review") return "Needs Review";

    return "Not Checked";
}

// ==========================================
// RECENT RESOURCES
// ==========================================

function renderDashboardResources(resources) {
    const tableBody = document.getElementById("dashboard-resources-body");
    const emptyState = document.getElementById("dashboard-resources-empty");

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

        // Display additional activity details when available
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

        if (error) {
            throw error;
        }

        const activities = data || [];

        activityCounter.textContent = count ?? activities.length;

        renderRecentActivities(activities);

        console.log("Dashboard activities loaded:", activities);

    } catch (error) {
        console.error("Unable to load dashboard activities:", error);

        activityCounter.textContent = "—";
        container.innerHTML = "";

        emptyState.hidden = true;

        const message = document.createElement("p");
        message.textContent =
            "Unable to load recent activities. Please try again.";

        container.appendChild(message);
    }
}

// ==========================================
// LOAD DASHBOARD RESOURCES
// ==========================================

async function loadDashboardResources() {
    const tableBody = document.getElementById("dashboard-resources-body");

    try {
        const { data: resources, error } = await window.supabaseClient
            .from("resources")
            .select("*");

        if (error) {
            throw error;
        }

        const resourceList = resources || [];

        const verified = resourceList.filter(
            resource => getResourceStatus(resource) === "Verified"
        ).length;

        const review = resourceList.filter(
            resource => getResourceStatus(resource) === "Needs Review"
        ).length;

        document.getElementById("dashboard-total").textContent =
            resourceList.length;

        document.getElementById("dashboard-verified").textContent =
            verified;

        document.getElementById("dashboard-review").textContent =
            review;

        renderDashboardResources(resourceList);
        renderPreservationOverview(resourceList);

        console.log("Dashboard resources loaded:", resourceList);

    } catch (error) {
        console.error("Unable to load dashboard resources:", error);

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

// ==========================================
// DASHBOARD INITIALIZATION
// ==========================================

async function updateDashboard() {
    await loadDashboardResources();
    await loadDashboardActivities();
}

window.adminAccessReady
    .then(() => {
        if (
            window.currentAdminRole === "admin" ||
            window.currentAdminRole === "viewer"
        ) {
            updateDashboard();
        }
    })
    .catch(error => {
        console.error("Dashboard access initialization failed:", error);
    });
