
const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "change-this-password";
const ADMIN_SESSION_KEY = "futureMemoryAdminSession";
const loginForm = document.getElementById("admin-login-form");
const usernameInput = document.getElementById("admin-username");
const passwordInput = document.getElementById("admin-password");
const togglePassword = document.getElementById("toggle-password");
const loginError = document.getElementById("login-error");

if (togglePassword && passwordInput) {
    togglePassword.addEventListener("click", () => {
        const isPasswordHidden = passwordInput.type === "password";

        passwordInput.type = isPasswordHidden ? "text" : "password";
        togglePassword.textContent = isPasswordHidden ? "Hide" : "Show";
        togglePassword.setAttribute(
            "aria-label",
            isPasswordHidden ? "Hide password" : "Show password"
        );
    });
}
if (loginForm) {
    loginForm.addEventListener("submit", (event) => {
        event.preventDefault();

        const username = usernameInput.value.trim();
        const password = passwordInput.value;

        loginError.textContent = "";

        if (
            username === ADMIN_USERNAME &&
            password === ADMIN_PASSWORD
        ) {
            sessionStorage.setItem(ADMIN_SESSION_KEY, "active");

            window.location.href = "admin.html";
        } else {
            loginError.textContent =
                "Incorrect username or password. Please try again.";

            passwordInput.value = "";
            passwordInput.focus();
        }
    });
}
