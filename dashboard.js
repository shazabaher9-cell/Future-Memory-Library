
const ACTIVITY_LOG_KEY = "futureMemoryLibraryActivityLog";

// Read activities from localStorage
function readLocalData(key) {
    try {
        const data = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(data) ? data : [];
    } catch (error) {
        console.error(`Could not read ${key}:`, error);
        return [];
    }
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

// Display recent resources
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

// Display preservation overview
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

// Display recent activities
function renderRecentActivities(activities) {
    const container = document.getElementById("dashboard-activities-list");
    const emptyState = document.getElementById("dashboard-activities-empty");

    container.innerHTML = "";

    const recentActivities = activities.slice(0, 5);

    if (recentActivities.length === 0) {
        emptyState.hidden = false;
        return;
    }

    emptyState.hidden = true;

    recentActivities.forEach(activity => {
        const item = document.createElement("article");
        item.className = "dashboard-activity";

        const information = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = activity.action || "Activity";

        const description = document.createElement("span");
        description.textContent =
            `${activity.resource || "System"} · ${activity.user || "Unknown user"}`;

        information.append(title, description);

        const date = document.createElement("time");
        date.textContent = formatDashboardDate(activity.date);

        item.append(information, date);
        container.appendChild(item);
    });
}

// Load dashboard data from Supabase
async function updateDashboard() {
    const tableBody = document.getElementById("dashboard-resources-body");

    try {
        const { data: resources, error } = await supabaseClient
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

        const activities = readLocalData(ACTIVITY_LOG_KEY);

        document.getElementById("dashboard-total").textContent =
            resourceList.length;

        document.getElementById("dashboard-verified").textContent =
            verified;

        document.getElementById("dashboard-review").textContent =
            review;

        document.getElementById("dashboard-activities").textContent =
            activities.length;

        renderDashboardResources(resourceList);
        renderPreservationOverview(resourceList);
        renderRecentActivities(activities);

        console.log("Dashboard resources loaded:", resourceList);

    } catch (error) {
        console.error("Unable to load dashboard resources:", error);

        tableBody.innerHTML = "";

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "Unable to load resources. Please try again.";

        row.appendChild(cell);
        tableBody.appendChild(row);
    }
}

window.adminAccessReady.then(() => {
    if (
        window.currentAdminRole === "admin" ||
        window.currentAdminRole === "viewer"
    ) {
        updateDashboard();
    }
});
