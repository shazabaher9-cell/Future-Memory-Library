const reportData = {
    resources: 20,
    formats: [
        { name: "PDF", count: 8 },
        { name: "PDF/A", count: 3 },
        { name: "TIFF", count: 3 },
        { name: "JPEG", count: 2 },
        { name: "MP4", count: 2 },
        { name: "MP3", count: 2 }
    ],

    integrity: [
        { name: "Verified", count: 15, color: "#1B6B4A" },
        { name: "Needs Review", count: 3, color: "#D69B32" },
        { name: "Not Checked", count: 2, color: "#8996A5" }
    ],

    metadata: [
        { name: "Complete", count: 16, color: "#2F9FC2" },
        { name: "Incomplete", count: 4, color: "#D69B32" }
    ],

    backupCopiesPerResource: 3,
    backupFrequency: "Daily"
};


const formatChart = document.getElementById("format-chart");
const integrityChart = document.getElementById("integrity-chart");
const metadataChart = document.getElementById("metadata-chart");

const periodFilter = document.getElementById("report-period");
const exportButton = document.getElementById("export-report");
const printButton = document.getElementById("print-report");


function createBarChart(container, data, colors) {

    if (!container) return;

    container.innerHTML = "";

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

    const legend = document.createElement("div");
    legend.className = "chart-legend";

    data.forEach(item => {

        const legendItem = document.createElement("div");
        legendItem.className = "chart-legend-item";

        const dot = document.createElement("span");
        dot.className = "chart-legend-dot";

        dot.style.setProperty(
            "--legend-color",
            item.color
        );

        const label = document.createElement("span");

        label.textContent = `${item.name}: ${item.count}`;

        legendItem.append(dot, label);

        legend.appendChild(legendItem);

    });

    container.appendChild(legend);

}


/* Display all charts */

function renderReports() {

    createBarChart(
        formatChart,
        reportData.formats,
        ["#163D73", "#2F9FC2", "#5BC0D8", "#6D91B5", "#8AB7C9", "#A4C9D5"]
    );

    createBarChart(
        integrityChart,
        reportData.integrity,
        reportData.integrity.map(item => item.color)
    );

    createLegend(integrityChart, reportData.integrity);

    createBarChart(
        metadataChart,
        reportData.metadata,
        reportData.metadata.map(item => item.color)
    );

    createLegend(metadataChart, reportData.metadata);

}

function exportReport() {

    const rows = [
      ["Future Memory Library - Reports"],
        ["Report Type", "Category", "Number of Resources"],
        ...reportData.formats.map(item => [
            "File Formats",
            item.name,
            item.count
        ]),
        ...reportData.integrity.map(item => [
            "Integrity Status",
            item.name,
            item.count
        ]),
        ...reportData.metadata.map(item => [
            "Metadata Status",
            item.name,
            item.count
        ]),
        ["Backup Policy", "Copies Per Resource", reportData.backupCopiesPerResource],
        ["Backup Policy", "Frequency", reportData.backupFrequency]
    ];

    const csvContent = "\uFEFF" + rows
        .map(row => row.map(value =>
            `"${String(value).replace(/"/g, '""')}"`
        ).join(","))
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




function printReport() {
    window.print();
}



function filterReports() {

    const selectedPeriod = periodFilter.value;

   
    if (selectedPeriod !== "all") {
        alert(
            "These demonstration reports are not connected to dated records yet. All figures remain unchanged."
        );

        periodFilter.value = "all";
    }

}

if (exportButton) {
    exportButton.addEventListener("click", exportReport);
}

if (printButton) {
    printButton.addEventListener("click", printReport);
}

if (periodFilter) {
    periodFilter.addEventListener("change", filterReports);
}
renderReports();  