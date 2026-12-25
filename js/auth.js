// Login and signup pages. All server calls go through js/api.js.
(function () {
    const { api, session } = window.DevHub;

    const form = document.querySelector(".auth-form");
    if (!form) return;

    const statusMessage = document.getElementById("form-status");
    const submitButton = form.querySelector('button[type="submit"]');
    const submitLabel = submitButton.textContent;
    const isSignup = form.id === "signup-form";
    const params = new URLSearchParams(window.location.search);

    // Where to go after logging in. Only plain page names are allowed (no open redirects).
    const next = params.get("next") || "";
    const nextPage = /^[\w-]+\.html$/.test(next) && !/^(login|signup)\.html$/.test(next) ? next : "dashboard.html";

    // Already logged in: nothing to do here
    if (session.isLoggedIn()) {
        window.location.replace(nextPage);
        return;
    }

    // ===== Notices from other pages =====
    const NOTICES = {
        expired: "Your session has expired. Please log in again.",
        login: "Please log in to continue."
    };
    if (params.get("registered")) statusMessage.textContent = "Account created. Log in to continue.";
    else if (params.get("loggedout")) statusMessage.textContent = "You have been logged out.";
    else if (params.get("deleted")) statusMessage.textContent = "Your account was deleted.";
    else if (NOTICES[params.get("reason")]) statusMessage.textContent = NOTICES[params.get("reason")];

    // ===== Validation =====
    const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const validators = {
        name: (value) => (value.trim().length >= 2 ? "" : "Enter your full name."),
        email: (value) => (EMAIL.test(value.trim()) ? "" : "Enter a valid email address."),
        password: (value) => {
            if (!isSignup) return value ? "" : "Enter your password.";
            if (value.length < 8) return "Use at least 8 characters.";
            if (!/^(?=.*[A-Za-z])(?=.*\d)/.test(value)) return "Add at least one letter and one number.";
            return "";
        },
        confirm: (value) => (value && value === form.elements.password.value ? "" : "Passwords do not match.")
    };

    // Server field names -> form field names
    const ALIASES = { fullName: "name", confirmPassword: "confirm" };

    function showFieldError(input, message) {
        input.setAttribute("aria-invalid", String(Boolean(message)));
        document.getElementById(`${input.id}-error`).textContent = message;
    }

    function validate(input) {
        const message = validators[input.name](input.value);
        showFieldError(input, message);
        return !message;
    }

    const checkedInputs = () => [...form.querySelectorAll("input")].filter((input) => validators[input.name]);

    // Check a field when the user leaves it, if they typed something
    form.addEventListener("focusout", (event) => {
        if (validators[event.target.name] && event.target.value) validate(event.target);
    });

    // Clear errors as soon as they are fixed
    form.addEventListener("input", (event) => {
        statusMessage.textContent = "";
        if (event.target.getAttribute("aria-invalid") === "true") validate(event.target);

        const { confirm } = form.elements;
        if (event.target.name === "password" && confirm && confirm.value) validate(confirm);
    });

    // Show / hide password buttons
    form.addEventListener("click", (event) => {
        const button = event.target.closest(".reveal");
        if (!button) return;

        const input = document.getElementById(button.dataset.target);
        const show = input.type === "password";
        input.type = show ? "text" : "password";
        button.textContent = show ? "Hide" : "Show";
        button.setAttribute("aria-pressed", String(show));
    });

    // ===== Submit =====
    function setBusy(busy) {
        submitButton.disabled = busy;
        submitButton.textContent = busy ? (isSignup ? "Creating account…" : "Logging in…") : submitLabel;
    }

    function showServerError(error) {
        const fieldErrors = Object.entries(error.fields || {})
            .map(([name, message]) => [form.elements[ALIASES[name] || name], String(message)])
            .filter(([input]) => input);

        if (fieldErrors.length) {
            fieldErrors.forEach(([input, message]) => showFieldError(input, message));
            fieldErrors[0][0].focus();
            statusMessage.textContent = "";
            return;
        }

        if (error.code === "INVALID_CREDENTIALS") {
            statusMessage.textContent = "Incorrect email or password. Please try again.";
            form.elements.password.focus();
            form.elements.password.select();
            return;
        }

        // Rate limit, network problems, server errors and anything else: the server's own message
        statusMessage.textContent = error.message || "Something went wrong. Please try again.";
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        statusMessage.textContent = "";

        const invalid = checkedInputs().filter((input) => !validate(input));
        if (invalid.length) {
            invalid[0].focus();
            return;
        }

        setBusy(true);
        try {
            if (isSignup) {
                await api.register({
                    fullName: form.elements.name.value.trim(),
                    email: form.elements.email.value.trim(),
                    password: form.elements.password.value,
                    confirmPassword: form.elements.confirm.value
                });
                window.location.href = "login.html?registered=1";
            } else {
                await api.login({
                    email: form.elements.email.value.trim(),
                    password: form.elements.password.value,
                    remember: Boolean(form.elements.remember && form.elements.remember.checked)
                });
                window.location.replace(nextPage);
            }
        } catch (error) {
            setBusy(false);
            showServerError(error);
        }
    });
})();
