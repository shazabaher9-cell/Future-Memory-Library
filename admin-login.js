
// ========================================
// ADMIN LOGIN - ADMIN & VIEWER
// ========================================

// Account IDs
const LOGIN_ADMIN_UID = "99d05869-2c53-4cc8-96d4-e88fb9787ed8";
const LOGIN_VIEWER_UID = "8f893d68-8a80-4eef-b674-eb6b4f001c2f";

// Doctor login details
const DOCTOR_USERNAME = "Prof Kareman";
const VIEWER_LOGIN_EMAIL = "prof.kareman@example.com";

// Form elements
const loginForm = document.getElementById("admin-login-form");
const usernameInput = document.getElementById("admin-username");
const passwordInput = document.getElementById("admin-password");
const togglePassword = document.getElementById("toggle-password");
const loginError = document.getElementById("login-error");

const submitButton = loginForm.querySelector(
    'button[type="submit"]'
);

// Show or hide password
if (togglePassword && passwordInput) {
    togglePassword.addEventListener("click", () => {
        const isHidden = passwordInput.type === "password";

        passwordInput.type = isHidden ? "text" : "password";
        togglePassword.textContent = isHidden ? "Hide" : "Show";

        togglePassword.setAttribute(
            "aria-label",
            isHidden ? "Hide password" : "Show password"
        );
    });
}

// Handle login
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    loginError.textContent = "";

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    // Convert doctor's username to her Supabase email
    const isViewerLogin =
        username.toLowerCase() === DOCTOR_USERNAME.toLowerCase();

    const loginEmail = isViewerLogin
        ? VIEWER_LOGIN_EMAIL
        : username;

    submitButton.disabled = true;
    submitButton.textContent = "Signing In...";

    try {
        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email: loginEmail,
                password: password
            });

        if (error) throw error;

        const user = data.user;

        // Allow only the two authorized accounts
        if (
            !user ||
            (user.id !== LOGIN_ADMIN_UID &&
             user.id !== LOGIN_VIEWER_UID)
        ) {
            await supabaseClient.auth.signOut();

            throw new Error("Unauthorized account.");
        }

        window.location.href = "admin.html";

    } catch (error) {
        console.error("Login error:", error);

        loginError.textContent =
            "Invalid username or password. Please try again.";

        passwordInput.value = "";
        passwordInput.focus();

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Sign In";
    }
});
