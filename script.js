
const RESOURCE_STORAGE_KEY = "futureMemoryLibraryResources";

const searchForm = document.querySelector(".search-form");
const searchInput = document.getElementById("library-search");

function getSavedResources() {
    try {
        return JSON.parse(
            localStorage.getItem(RESOURCE_STORAGE_KEY) || "[]"
        );
    } catch (error) {
        console.error("Unable to load resources:", error);
        return [];
    }
}

function searchResources(searchTerm) {
    const resources = getSavedResources();

    const term = searchTerm.trim().toLowerCase();

    if (!term) {
        return [];
    }

    return resources.filter((resource) => {
        const searchableText = [
            resource.title,
            resource.creator,
            resource.type,
            resource.format,
            resource.keywords,
            resource.description
        ].join(" ").toLowerCase();

        return searchableText.includes(term);
    });
}

if (searchForm && searchInput) {
    searchForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const searchTerm = searchInput.value.trim();

        if (!searchTerm) {
            searchInput.focus();
            return;
        }

        const results = searchResources(searchTerm);

        console.log("Search results:", results);

        if (results.length === 0) {
            alert("No matching resources were found.");
            return;
        }

        const firstResult = results[0];

        window.location.href =
    `public-resource-details.html?id=${encodeURIComponent(firstResult.id)}`;
    });
}
async function testSupabaseConnection() {
    const { data, error } = await supabaseClient
        .from('resources')
        .select('*')
        .limit(5);

    if (error) {
        console.error("Supabase Error:", error);
        return;
    }

    console.log("Supabase Connected Successfully!");
    console.log("Resources:", data);
}

testSupabaseConnection();
