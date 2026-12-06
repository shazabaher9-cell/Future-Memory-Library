
// ========================================
// ADMIN AUTHENTICATION & ROLE CHECK
// ========================================

// Administrator account
const ADMIN_UID = "99d05869-2c53-4cc8-96d4-e88fb9787ed8";

// Viewer account
const VIEWER_UID = "8f893d68-8a80-4eef-b674-eb6b4f001c2f";

// Current user's role
window.currentAdminRole = null;

// Check access
async function checkAdminAccess() {
    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) throw error;

        const session = data.session;

        if (!session) {
            window.location.replace("admin-login.html");
            return;
        }

        const userId = session.user.id;

        if (userId === ADMIN_UID) {
            window.currentAdminRole = "admin";
        } 
        else if (userId === VIEWER_UID) {
            window.currentAdminRole = "viewer";
        } 
        else {
            await supabaseClient.auth.signOut();
            window.location.replace("admin-login.html");
            return;
        }

        console.log(
            "Access granted. Role:",
            window.currentAdminRole
        );

    } catch (error) {
        console.error("Admin authentication error:", error);
        window.location.replace("admin-login.html");
    }
}

// Make the access check available to other page scripts
window.adminAccessReady = checkAdminAccess();

// Redirect after logout
supabaseClient.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") {
        window.currentAdminRole = null;
        window.location.replace("admin-login.html");
    }
});


document.addEventListener("DOMContentLoaded", () => {
    const nav = document.querySelector(".nav");

    if (!nav) return;

    const storageKey = "adminNavScroll";

    // Save the current navigation position whenever it changes
    nav.addEventListener("scroll", () => {
        sessionStorage.setItem(storageKey, nav.scrollLeft);
    }, { passive: true });

    // Restore the saved position after the page layout is ready
    const restoreNavPosition = () => {
        const savedScroll = sessionStorage.getItem(storageKey);

        if (savedScroll !== null) {
            nav.scrollLeft = Number(savedScroll);
        }
    };

    requestAnimationFrame(() => {
        requestAnimationFrame(restoreNavPosition);
    });

    window.addEventListener("pageshow", restoreNavPosition);

    // Save before navigating to another admin page
    nav.addEventListener("click", (event) => {
        const link = event.target.closest("a");

        if (link) {
            sessionStorage.setItem(storageKey, nav.scrollLeft);
        }
    }, true);
});

