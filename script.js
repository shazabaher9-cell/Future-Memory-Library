
const searchForm = document.querySelector(".search-form");
const searchInput = document.getElementById("library-search");
const resourcesGrid = document.getElementById("public-resources-grid");

async function loadPublicResources() {
    if (!resourcesGrid) return;

    resourcesGrid.innerHTML = "<p>Loading digital resources...</p>";

    const { data, error } = await supabaseClient
        .from("resources")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Error loading resources:", error);
        resourcesGrid.innerHTML = "<p>Unable to load resources.</p>";
        return;
    }

    if (!data || data.length === 0) {
        resourcesGrid.innerHTML = "<p>No resources available yet.</p>";
        return;
    }

    resourcesGrid.innerHTML = "";

    data.forEach((resource) => {
        const card = document.createElement("article");
        card.className = "card resource";

        const title = document.createElement("h3");
        title.textContent = resource.title || "Untitled Resource";

        const creator = document.createElement("p");
        creator.textContent = resource.creator || "Unknown Creator";

        const type = document.createElement("p");
        type.textContent = resource.type || "Digital Resource";

        const format = document.createElement("span");
        format.textContent = resource.format || "Unknown Format";

        const link = document.createElement("a");
        link.href = `public-resource-details.html?id=${encodeURIComponent(resource.id)}`;
        link.textContent = "View Resource";

        card.append(title, creator, type, format, link);
        resourcesGrid.appendChild(card);
    });
}

if (resourcesGrid) {
    loadPublicResources();
}
