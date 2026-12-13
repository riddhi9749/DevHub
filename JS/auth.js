const form = document.querySelector(".auth-form");
const statusMessage = document.getElementById("form-status");
const isSignup = form.id === "signup-form";

const validators = {
    name: (value) => value.trim().length >= 2 ? "" : "Enter your full name.",
    email: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? "" : "Invalid email.",
    password: (value) => {
        if (value.length < 8) return "Password too short. Use at least 8 characters.";
        if (isSignup && !/^(?=.*[A-Za-z])(?=.*\d)/.test(value)) return "Add at least one letter and one number.";
        return "";
    },
    confirm: (value) => value && value === form.elements.password.value ? "" : "Passwords do not match."
};

function validate(input) {
    const message = validators[input.name](input.value);
    input.setAttribute("aria-invalid", String(Boolean(message)));
    document.getElementById(`${input.id}-error`).textContent = message;
    return !message;
}

// Check a field when the user leaves it, if they typed something
form.addEventListener("focusout", (event) => {
    if (event.target.matches("input") && event.target.value) validate(event.target);
});

// Clear errors as soon as they are fixed
form.addEventListener("input", (event) => {
    statusMessage.textContent = "";
    if (event.target.getAttribute("aria-invalid") === "true") validate(event.target);

    const { confirm } = form.elements;
    if (event.target.name === "password" && confirm && confirm.value) validate(confirm);
});

form.addEventListener("submit", (event) => {
    event.preventDefault();
    const inputs = [...form.querySelectorAll("input")];
    const invalid = inputs.filter((input) => !validate(input));

    if (invalid.length) {
        statusMessage.textContent = "";
        invalid[0].focus();
        return;
    }

    // Replaced by the API request once the backend exists
    statusMessage.textContent = isSignup
        ? "Your details are valid. No account was created because the server is not connected yet."
        : "Your details are valid. Login will work once the server is connected.";
});

form.addEventListener("click", (event) => {
    const button = event.target.closest(".reveal");
    if (!button) return;

    const input = document.getElementById(button.dataset.target);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    button.textContent = show ? "Hide" : "Show";
    button.setAttribute("aria-pressed", String(show));
});

// ===============================
// PASSWORD VISIBILITY TOGGLE
// ===============================

function setupPasswordToggle(buttonId, inputId) {
    const toggleButton = document.getElementById(buttonId);
    const passwordInput = document.getElementById(inputId);

    // Only run if both elements exist on the current page
    if (!toggleButton || !passwordInput) {
        return;
    }

    toggleButton.addEventListener("click", function () {
        if (passwordInput.type === "password") {
            passwordInput.type = "text";
            toggleButton.textContent = "🙈";
        } else {
            passwordInput.type = "password";
            toggleButton.textContent = "👁";
        }
    });
}

// Login Page
setupPasswordToggle("togglePassword", "password");

// Signup Page
setupPasswordToggle("togglePassword", "password");
setupPasswordToggle("toggleConfirmPassword", "confirmPassword");