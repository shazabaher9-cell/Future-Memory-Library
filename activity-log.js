
(function () {
    // ========================================
    // SUPABASE CLIENT
    // ========================================

    function getSupabaseClient() {
        return window.supabaseClient ||
            (typeof supabaseClient !== "undefined" ? supabaseClient : null);
    }

    // ========================================
    // WAIT FOR ADMIN ACCESS
    // ========================================

    async function waitForAdminAccess() {
        if (window.adminAccessReady) {
            await window.adminAccessReady;
        }

        const client = getSupabaseClient();

        if (!client) {
            throw new Error("Supabase client is not available.");
        }

        const { data: { user }, error } = await client.auth.getUser();

        if (error) throw error;

        if (!user) {
            throw new Error("No authenticated user found.");
        }

        return { client, user };
    }

    // ========================================
    // USER DISPLAY NAME
    // ========================================

    function getUserDisplayName(user) {
        return (
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            user.email ||
            "Unknown user"
        );
    }

    // ========================================
    // LOG NEW ACTIVITY
    // Available on every admin page
    // ========================================

    async function logActivity({
        action,
        resource = "System",
        details = "",
        status = "Success",
        user
    } = {}) {
        try {
            if (!action) {
                throw new Error("Activity action is required.");
            }

            const { client, user: authUser } = await waitForAdminAccess();

            const allowedStatuses = ["Success", "Failed", "Pending"];

            const activityStatus = allowedStatuses.includes(status)
                ? status
                : "Success";

            const newActivity = {
                action: String(action),
                user_name: user || getUserDisplayName(authUser),
                resource: String(resource),
                details: String(details),
                status: activityStatus,
                user_id: authUser.id
            };

            const { error } = await client
                .from("activity_logs")
                .insert([newActivity]);

            if (error) throw error;

            // Refresh only if the Activity Log page is open.
            if (typeof window.refreshActivityLog === "function") {
                await window.refreshActivityLog();
            }

            return true;

        } catch (error) {
            console.error("Could not save activity:", error);
            return false;
        }
    }

    // Make logging available immediately on every page.
    window.logActivity = logActivity;

    // ========================================
    // ACTIVITY LOG PAGE ELEMENTS
    // ========================================

    const activityTableBody =
        document.getElementById("activity-table-body");

    const searchInput =
        document.getElementById("activity-search");

    const typeFilter =
        document.getElementById("activity-type");

    const statusFilter =
        document.getElementById("activity-status");

    const totalActivitiesElement =
        document.getElementById("total-activities");

    const successfulActivitiesElement =
        document.getElementById("successful-activities");

    const failedActivitiesElement =
        document.getElementById("failed-activities");

    const activeAdministratorsElement =
        document.getElementById("active-administrators");

    let activityRecords = [];

    // ========================================
    // LOAD ACTIVITY LOG
    // ========================================

    async function getActivityLog() {
        const { client } = await waitForAdminAccess();

        const { data, error } = await client
            .from("activity_logs")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(1000);

        if (error) throw error;

        return (data || []).map(activity => ({
            id: activity.id,
            action: activity.action,
            user: activity.user_name,
            resource: activity.resource,
            date: activity.created_at,
            status: activity.status,
            details: activity.details
        }));
    }

    // ========================================
    // FORMAT DATE
    // ========================================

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

    // ========================================
    // UPDATE STATISTICS
    // ========================================

    function updateActivityStatistics(activities) {
        const successful = activities.filter(
            activity => activity.status === "Success"
        ).length;

        const failed = activities.filter(
            activity => activity.status === "Failed"
        ).length;

        const administrators = new Set(
            activities.map(activity => activity.user).filter(Boolean)
        );

        if (totalActivitiesElement) {
            totalActivitiesElement.textContent = activities.length;
        }

        if (successfulActivitiesElement) {
            successfulActivitiesElement.textContent = successful;
        }

        if (failedActivitiesElement) {
            failedActivitiesElement.textContent = failed;
        }

        if (activeAdministratorsElement) {
            activeAdministratorsElement.textContent = administrators.size;
        }
    }

    // ========================================
    // RENDER TABLE
    // ========================================

    function renderActivityTable(activities) {
        if (!activityTableBody) return;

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

            const labels = [
                "Activity",
                "User",
                "Resource",
                "Date & Time",
                "Status",
                "Details"
            ];

            values.forEach((value, index) => {
                const cell = document.createElement("td");

                cell.setAttribute("data-label", labels[index]);

                if (index === 4) {
                    const badge = document.createElement("span");

                    badge.className =
                        "activity-status " + String(value).toLowerCase();

                    badge.textContent = value;
                    cell.appendChild(badge);
                } else {
                    cell.textContent = value;
                }

                row.appendChild(cell);
            });

            activityTableBody.appendChild(row);
        });
    }

    // ========================================
    // FILTER ACTIVITIES
    // ========================================

    function filterActivities() {
        if (!activityTableBody) return;

        const searchText = searchInput
            ? searchInput.value.trim().toLowerCase()
            : "";

        const selectedType = typeFilter
            ? typeFilter.value.trim().toLowerCase()
            : "";

        const selectedStatus = statusFilter
            ? statusFilter.value.trim().toLowerCase()
            : "";

        const filteredActivities = activityRecords.filter(activity => {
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

    // ========================================
    // REFRESH ACTIVITY LOG
    // ========================================

    async function refreshActivityLog() {
        if (!activityTableBody) return;

        try {
            activityTableBody.innerHTML = `
                <tr>
                    <td colspan="6">Loading activities...</td>
                </tr>
            `;

            activityRecords = await getActivityLog();

            updateActivityStatistics(activityRecords);
            filterActivities();

        } catch (error) {
            console.error("Could not load activity log:", error);

            activityTableBody.innerHTML = `
                <tr>
                    <td colspan="6">
                        Could not load activities. Please check your connection and permissions.
                    </td>
                </tr>
            `;
        }
    }

    // Make refresh available to the logging function.
    window.refreshActivityLog = refreshActivityLog;

    // ========================================
    // EVENT LISTENERS
    // ========================================

    if (searchInput) {
        searchInput.addEventListener("input", filterActivities);
    }

    if (typeFilter) {
        typeFilter.addEventListener("change", filterActivities);
    }

    if (statusFilter) {
        statusFilter.addEventListener("change", filterActivities);
    }

    // ========================================
    // INITIALIZE ONLY ON ACTIVITY LOG PAGE
    // ========================================

    if (activityTableBody) {
        refreshActivityLog();

        window.addEventListener("focus", refreshActivityLog);
    }

})();
