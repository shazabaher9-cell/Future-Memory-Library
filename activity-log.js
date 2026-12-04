
const ACTIVITY_LOG_KEY = "futureMemoryLibraryActivityLog";

const activityTableBody = document.getElementById("activity-table-body");
const searchInput = document.getElementById("activity-search");
const typeFilter = document.getElementById("activity-type");
const statusFilter = document.getElementById("activity-status");

const totalActivitiesElement = document.getElementById("total-activities");
const successfulActivitiesElement = document.getElementById("successful-activities");
const failedActivitiesElement = document.getElementById("failed-activities");
const activeAdministratorsElement = document.getElementById("active-administrators");

function getActivityLog() {
    try {
        const savedActivities = JSON.parse(
            localStorage.getItem(ACTIVITY_LOG_KEY)
        );

        return Array.isArray(savedActivities) ? savedActivities : [];
    } catch (error) {
        console.error("Could not read activity log:", error);
        return [];
    }
}


function logActivity({
    action,
    resource = "System",
    details = "",
    status = "Success",
    user = "Shaza Baher"
}) {
    const allowedStatuses = ["Success", "Failed", "Pending"];

    const activityStatus = allowedStatuses.includes(status)
        ? status
        : "Success";

    const newActivity = {
        id: Date.now().toString() + Math.random().toString(16).slice(2),
        action: action,
        user: user,
        resource: resource,
        date: new Date().toISOString(),
        status: activityStatus,
        details: details
    };

    const activities = getActivityLog();

    activities.unshift(newActivity);

    try {
        localStorage.setItem(
            ACTIVITY_LOG_KEY,
            JSON.stringify(activities)
        );

        return true;
    } catch (error) {
        console.error("Could not save activity:", error);
        return false;
    }
}

function formatActivityDate(dateValue) {
    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
        return "Unknown date";
    }

    return date.toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function updateActivityStatistics(activities) {
    const successfulActivities = activities.filter(
        activity => activity.status === "Success"
    ).length;

    const failedActivities = activities.filter(
        activity => activity.status === "Failed"
    ).length;

    const administrators = new Set(
        activities.map(activity => activity.user).filter(Boolean)
    );

    totalActivitiesElement.textContent = activities.length;
    successfulActivitiesElement.textContent = successfulActivities;
    failedActivitiesElement.textContent = failedActivities;
    activeAdministratorsElement.textContent = administrators.size;
}

function renderActivityTable(activities) {
    activityTableBody.innerHTML = "";

    if (activities.length === 0) {
        const emptyRow = document.createElement("tr");
        const emptyCell = document.createElement("td");

        emptyCell.colSpan = 6;
        emptyCell.textContent = "No activities found.";

        emptyRow.appendChild(emptyCell);
        activityTableBody.appendChild(emptyRow);

        return;
    }

    activities.forEach(activity => {
        const row = document.createElement("tr");

        const values = [
            activity.action || "Unknown activity",
            activity.user || "Unknown user",
            activity.resource || "System",
            formatActivityDate(activity.date),
            activity.status || "Pending",
            activity.details || "No additional details"
        ];

        values.forEach((value, index) => {
            const cell = document.createElement("td");

            const labels = [
                "Activity",
                "User",
                "Resource",
                "Date & Time",
                "Status",
                "Details"
            ];

            cell.setAttribute("data-label", labels[index]);

            if (index === 4) {
                const statusBadge = document.createElement("span");

                statusBadge.className =
                    "activity-status " +
                    String(value).toLowerCase();

                statusBadge.textContent = value;

                cell.appendChild(statusBadge);
            } else {
                cell.textContent = value;
            }

            row.appendChild(cell);
        });

        activityTableBody.appendChild(row);
    });
}

function filterActivities() {
    const activities = getActivityLog();

    const searchText = searchInput.value.trim().toLowerCase();
    const selectedType = typeFilter.value.trim().toLowerCase();
    const selectedStatus = statusFilter.value.trim().toLowerCase();

    const filteredActivities = activities.filter(activity => {
        const searchableText = [
            activity.action,
            activity.resource,
            activity.user,
            activity.details
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(searchText);

        const matchesType = !selectedType ||
            String(activity.action).toLowerCase().includes(selectedType);

        const matchesStatus = !selectedStatus ||
            String(activity.status).toLowerCase() === selectedStatus;

        return matchesSearch && matchesType && matchesStatus;
    });

    renderActivityTable(filteredActivities);
}


function refreshActivityLog() {
    const activities = getActivityLog();

    updateActivityStatistics(activities);
    filterActivities();
}


searchInput.addEventListener("input", filterActivities);
typeFilter.addEventListener("change", filterActivities);
statusFilter.addEventListener("change", filterActivities);


window.logActivity = logActivity;

window.addEventListener("storage", event => {
    if (event.key === ACTIVITY_LOG_KEY) {
        refreshActivityLog();
    }
});


refreshActivityLog();
