
const supabaseClient = window.supabaseClient;

const elements = {
    totalResources: document.getElementById("total-resources"),
    totalFormats: document.getElementById("total-formats"),
    verifiedResources: document.getElementById("verified-resources"),
    incompleteMetadata: document.getElementById("incomplete-metadata"),
    formatChart: document.getElementById("format-chart"),
    integrityChart: document.getElementById("integrity-chart"),
    metadataChart: document.getElementById("metadata-chart"),
    periodFilter: document.getElementById("report-period"),
    exportButton: document.getElementById("export-report"),
    printButton: document.getElementById("print-report")
};

let reportData = {
    resources: [],
    checksums: [],
    backups: [],
    activities: [],
    formats: [],
    integrity: [],
    metadata: [],
    backupCopiesPerResource: 3,
    backupFrequency: "Daily"
};

let filteredData = {
    resources: [],
    checksums: [],
    backups: [],
    activities: []
};

function getClient() {
    const client = window.supabaseClient || supabaseClient;

    if (!client) {
        throw new Error("Supabase client is not available.");
    }

    return client;
}

async function waitForAdminAccess() {
    if (window.adminAccessReady) {
        await window.adminAccessReady;
    }

    const client = getClient();
    const { data, error } = await client.auth.getUser();

    if (error) throw error;

    if (!data.user) {
        throw new Error("Please log in to view reports.");
    }

    return client;
}

function getValue(object, fields, fallback = "") {
    for (const field of fields) {
        const value = object?.[field];

        if (value !== null && value !== undefined && value !== "") {
            return value;
        }
    }

    return fallback;
}

function getDate(object, fields) {
    const value = getValue(object, fields, null);

    if (!value) return null;

    const date = new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

function isWithinPeriod(date, period) {
    if (period === "all") return true;
    if (!date) return false;

    const now = new Date();
    const start = new Date(now);

    if (period === "month") {
        start.setDate(now.getDate() - 30);
    } else if (period === "quarter") {
        start.setMonth(now.getMonth() - 3);
    } else if (period === "year") {
        start.setFullYear(now.getFullYear() - 1);
    }

    return date >= start && date <= now;
}

function getResourceDate(resource) {
    return getDate(resource, [
        "created_at",
        "date_added",
        "created_date",
        "date_created"
    ]);
}

function getFormat(resource) {
    return String(getValue(resource, [
        "file_format",
        "format",
        "file_type",
        "original_format",
        "preservation_format",
        "mime_type"
    ], "Unknown")).trim().toUpperCase();
}

function isMetadataComplete(resource) {
    const explicitStatus = String(getValue(resource, [
        "metadata_status",
        "metadata_quality",
        "metadata_completeness"
    ], "")).toLowerCase();

    if (["complete", "completed", "good"].includes(explicitStatus)) {
        return true;
    }

    if (["incomplete", "missing", "needs review"].includes(explicitStatus)) {
        return false;
    }

    const metadataObject = resource.metadata;

    if (metadataObject && typeof metadataObject === "object") {
        const values = Object.values(metadataObject);
        return values.length > 0 &&
            values.every(value => value !== null && String(value).trim() !== "");
    }

    const title = getValue(resource, ["title", "resource_title"]);
    const creator = getValue(resource, ["creator", "author", "created_by"]);
    const description = getValue(resource, ["description", "abstract"]);
    const identifier = getValue(resource, ["identifier", "resource_identifier"]);

    return Boolean(title && creator && description && identifier);
}

function normalizeIntegrityStatus(value) {
    const status = String(value || "").toLowerCase();

    if (["verified", "passed", "valid", "success", "intact"].includes(status)) {
        return "Verified";
    }

    if (["review", "needs review", "failed", "mismatch", "corrupted", "error"].includes(status)) {
        return "Needs Review";
    }

    return "Not Checked";
}

function countBy(items, getName) {
    const counts = {};

    items.forEach(item => {
        const name = getName(item) || "Unknown";
        counts[name] = (counts[name] || 0) + 1;
    });

    return Object.entries(counts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count);
}

async function loadReportData() {
    const client = await waitForAdminAccess();

    const [
        resourcesResult,
        checksumsResult,
        backupsResult,
        activitiesResult
    ] = await Promise.all([
        client.from("resources").select("*"),
        client.from("preservation_checksums").select("*"),
        client.from("backup_history").select("*"),
        client.from("activity_logs").select("*")
    ]);

    const results = [
        ["Resources", resourcesResult],
        ["Preservation checksums", checksumsResult],
        ["Backup history", backupsResult],
        ["Activity logs", activitiesResult]
    ];

    for (const [name, result] of results) {
        if (result.error) {
            throw new Error(`${name}: ${result.error.message}`);
        }
    }

    reportData.resources = resourcesResult.data || [];
    reportData.checksums = checksumsResult.data || [];
    reportData.backups = backupsResult.data || [];
    reportData.activities = activitiesResult.data || [];

    applyPeriodFilter();
}

function applyPeriodFilter() {
    const period = elements.periodFilter?.value || "all";

    filteredData.resources = reportData.resources.filter(resource =>
        isWithinPeriod(getResourceDate(resource), period)
    );

    filteredData.checksums = reportData.checksums.filter(record =>
        isWithinPeriod(
            getDate(record, ["last_checked_at", "checksum_created_at", "created_at"]),
            period
        )
    );

    filteredData.backups = reportData.backups.filter(record =>
        isWithinPeriod(getDate(record, ["created_at"]), period)
    );

    filteredData.activities = reportData.activities.filter(record =>
        isWithinPeriod(getDate(record, ["created_at"]), period)
    );

    renderReports();
}

function createBarChart(container, data, colors) {
    if (!container) return;

    container.innerHTML = "";

    if (!data.length) {
        container.textContent = "No data available for this period.";
        return;
    }

    const maximum = Math.max(...data.map(item => item.count), 1);

    data.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "chart-row";

        const label = document.createElement("span");
        label.className = "chart-label";
        label.textContent = item.name;

        const track = document.createElement("div");
        track.className = "chart-track";

        const fill = document.createElement("span");
        fill.className = "chart-fill";

        fill.style.setProperty(
            "--bar-width",
            `${(item.count / maximum) * 100}%`
        );

        fill.style.setProperty(
            "--bar-color",
            colors[index % colors.length]
        );

        track.appendChild(fill);

        const value = document.createElement("strong");
        value.className = "chart-value";
        value.textContent = item.count;

        row.append(label, track, value);
        container.appendChild(row);
    });
}

function createLegend(container, data) {
    if (!container) return;

    const legend = document.createElement("div");
    legend.className = "chart-legend";

    data.forEach(item => {
        const legendItem = document.createElement("div");
        legendItem.className = "chart-legend-item";

        const dot = document.createElement("span");
        dot.className = "chart-legend-dot";
        dot.style.setProperty("--legend-color", item.color);

        const label = document.createElement("span");
        label.textContent = `${item.name}: ${item.count}`;

        legendItem.append(dot, label);
        legend.appendChild(legendItem);
    });

    container.appendChild(legend);
}

function updateDetailValue(sectionId, labelText, value) {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const rows = section.querySelectorAll(".report-detail-row");

    rows.forEach(row => {
        const label = row.querySelector("span");

        if (label?.textContent.trim() === labelText) {
            const strong = row.querySelector("strong");

            if (strong) strong.textContent = value;
        }
    });
}

function updateReportsSummary() {
    const resources = filteredData.resources;
    const checksums = filteredData.checksums;

    const formats = countBy(resources, getFormat);

    const checksumByResource = new Map();

    checksums.forEach(record => {
        checksumByResource.set(String(record.resource_id), record);
    });

    const integrityCounts = {
        "Verified": 0,
        "Needs Review": 0,
        "Not Checked": 0
    };

    resources.forEach(resource => {
        const record = checksumByResource.get(String(resource.id));

        const status = record
            ? normalizeIntegrityStatus(record.integrity_status)
            : "Not Checked";

        integrityCounts[status]++;
    });

    const metadataCounts = {
        "Complete": 0,
        "Incomplete": 0
    };

    resources.forEach(resource => {
        if (isMetadataComplete(resource)) {
            metadataCounts.Complete++;
        } else {
            metadataCounts.Incomplete++;
        }
    });

    reportData.formats = formats;
    reportData.integrity = Object.entries(integrityCounts)
        .map(([name, count]) => ({
            name,
            count,
            color: name === "Verified"
                ? "#1B6B4A"
                : name === "Needs Review"
                    ? "#D69B32"
                    : "#8996A5"
        }));

    reportData.metadata = Object.entries(metadataCounts)
        .map(([name, count]) => ({
            name,
            count,
            color: name === "Complete" ? "#2F9FC2" : "#D69B32"
        }));

    if (elements.totalResources) {
        elements.totalResources.textContent = resources.length;
    }

    if (elements.totalFormats) {
        elements.totalFormats.textContent = formats.length;
    }

    if (elements.verifiedResources) {
        elements.verifiedResources.textContent = integrityCounts.Verified;
    }

    if (elements.incompleteMetadata) {
        elements.incompleteMetadata.textContent = metadataCounts.Incomplete;
    }

    const formatPanel = document.querySelector("#collection-report .report-panel-heading span");

    if (formatPanel) {
        formatPanel.textContent = `${resources.length} Resources`;
    }

    const metadataPanel = document.querySelector("#metadata-report .report-panel-heading span");

    if (metadataPanel) {
        metadataPanel.textContent = `${resources.length} Records`;
    }

    updateDetailValue("preservation-report", "Verified Resources", integrityCounts.Verified);
    updateDetailValue("preservation-report", "Requires Review", integrityCounts["Needs Review"]);
    updateDetailValue("preservation-report", "Not Yet Checked", integrityCounts["Not Checked"]);

    const targetCopies = resources.length * reportData.backupCopiesPerResource;

    updateDetailValue("backup-report", "Total Digital Resources", resources.length);
    updateDetailValue("backup-report", "Required Copies Per Resource", reportData.backupCopiesPerResource);
    updateDetailValue("backup-report", "Target Backup Copies", targetCopies);
    updateDetailValue("backup-report", "Backup Frequency", reportData.backupFrequency);
}

function renderActivitySummary() {
    const panel = document.querySelector("#activity-report .report-panel");

    if (!panel) return;

    const activities = filteredData.activities;
    const successful = activities.filter(item => item.status === "Success").length;
    const failed = activities.filter(item => item.status === "Failed").length;
    const pending = activities.filter(item => item.status === "Pending").length;

    panel.innerHTML = `
        <div class="report-panel-heading">
            <h3>Activity Summary</h3>
        </div>
        <div class="report-details">
            <div class="report-detail-row">
                <span>Total Activity Records</span>
                <strong>${activities.length}</strong>
            </div>
            <div class="report-detail-row">
                <span>Successful Activities</span>
                <strong>${successful}</strong>
            </div>
            <div class="report-detail-row">
                <span>Failed Activities</span>
                <strong>${failed}</strong>
            </div>
            <div class="report-detail-row">
                <span>Pending Activities</span>
                <strong>${pending}</strong>
            </div>
        </div>
    `;
}

function renderBackupSummary() {
    const panel = document.querySelector("#backup-report .report-panel");

    if (!panel) return;

    const backupCount = filteredData.backups.length;
    const successful = filteredData.backups.filter(item =>
        String(item.status || "").toLowerCase() === "success"
    ).length;

    const rows = panel.querySelectorAll(".report-detail-row");

    const existingRows = Array.from(rows);

    let summary = panel.querySelector(".backup-activity-summary");

    if (!summary) {
        summary = document.createElement("div");
        summary.className = "report-details backup-activity-summary";
        panel.appendChild(summary);
    }

    summary.innerHTML = `
        <div class="report-detail-row">
            <span>Backup Operations</span>
            <strong>${backupCount}</strong>
        </div>
        <div class="report-detail-row">
            <span>Successful Backups</span>
            <strong>${successful}</strong>
        </div>
    `;
}

function renderReports() {
    updateReportsSummary();

    createBarChart(
        elements.formatChart,
        reportData.formats,
        ["#163D73", "#2F9FC2", "#5BC0D8", "#6D91B5", "#8AB7C9", "#A4C9D5"]
    );

    createBarChart(
        elements.integrityChart,
        reportData.integrity,
        reportData.integrity.map(item => item.color)
    );

    createLegend(elements.integrityChart, reportData.integrity);

    createBarChart(
        elements.metadataChart,
        reportData.metadata,
        reportData.metadata.map(item => item.color)
    );

    createLegend(elements.metadataChart, reportData.metadata);

    renderActivitySummary();
    renderBackupSummary();
}

function escapeCSV(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function exportReport() {
    const rows = [
        ["Future Memory Library - Reports"],
        ["Reporting Period", elements.periodFilter?.selectedOptions[0]?.textContent || "All Time"],
        [],
        ["Collection Summary"],
        ["Total Resources", filteredData.resources.length],
        ["File Formats", reportData.formats.length],
        ["Verified Resources", reportData.integrity.find(item => item.name === "Verified")?.count || 0],
        ["Incomplete Metadata", reportData.metadata.find(item => item.name === "Incomplete")?.count || 0],
        [],
        ["File Formats", "Resource Count"],
        ...reportData.formats.map(item => [item.name, item.count]),
        [],
        ["Integrity Status", "Resource Count"],
        ...reportData.integrity.map(item => [item.name, item.count]),
        [],
        ["Metadata Status", "Resource Count"],
        ...reportData.metadata.map(item => [item.name, item.count]),
        [],
        ["Backup Operations", filteredData.backups.length],
        ["Activity Records", filteredData.activities.length]
    ];

    const csvContent = "\uFEFF" + rows
        .map(row => row.map(escapeCSV).join(","))
        .join("\n");

    const file = new Blob(
        [csvContent],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(file);
    const link = document.createElement("a");

    link.href = url;
    link.download = "future-memory-library-reports.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}

function showReportError(error) {
    console.error("Reports error:", error);

    const main = document.querySelector(".reports-page");
    if (!main) return;

    let message = document.getElementById("reports-error");

    if (!message) {
        message = document.createElement("p");
        message.id = "reports-error";
        message.className = "report-notice";
        main.prepend(message);
    }

    message.textContent =
        `Could not load reports: ${error.message || "Please check your connection and permissions."}`;
}

async function initializeReports() {
    try {
        await loadReportData();

        if (elements.periodFilter) {
            elements.periodFilter.addEventListener("change", applyPeriodFilter);
        }

        if (elements.exportButton) {
            elements.exportButton.addEventListener("click", exportReport);
        }

        if (elements.printButton) {
            elements.printButton.addEventListener("click", () => window.print());
        }

        const demoLabel = document.querySelector(".reports-data-label");

        if (demoLabel) {
            demoLabel.textContent = "Live Database Data";
        }

    } catch (error) {
        showReportError(error);
    }
}

initializeReports();
