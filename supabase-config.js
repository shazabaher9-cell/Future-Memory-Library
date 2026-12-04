const SUPABASE_URL = "https://aprlmhbzklwyznwuzbnu.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HBQ0UkfkJY5KYounwiERew_crj5IVqg";

const supabaseClient = supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);
supabaseClient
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