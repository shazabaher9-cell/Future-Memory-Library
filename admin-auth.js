
const ADMIN_UID = "99d05869-2c53-4cc8-96d4-e88fb9787ed9";

async function checkAdminAccess() {
    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        const session = data.session;

        if (!session || session.user.id !== ADMIN_UID) {
            await supabaseClient.auth.signOut();

            window.location.replace("admin-login.html");
            return;
        }

    } catch (error) {
        console.error("Admin authentication error:", error);

        window.location.replace("admin-login.html");
    }
}

checkAdminAccess();

supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
        window.location.replace("admin-login.html");
    }
});