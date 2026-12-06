
(function () {
    const SUPABASE_URL = "https://aprlmhbzklwyznwuzbnu.supabase.co";

    const SUPABASE_PUBLISHABLE_KEY =
        "sb_publishable_HBQ0UkfkJY5KYounwiERew_crj5IVqg";

    if (!window.supabase || !window.supabase.createClient) {
        console.error("Supabase library is not loaded.");
        return;
    }

    window.supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY
    );

    console.log("Supabase client initialized successfully!");

    window.supabaseClient
        .from("resources")
        .select("id")
        .limit(1)
        .then(({ data, error }) => {
            if (error) {
                console.error("Supabase connection error:", error);
            } else {
                console.log("Supabase connected successfully!", data);
            }
        });
})();
