// Small helpers shared by the dashboard modules.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});

    const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ESCAPES[char]);

    function debounce(fn, wait = 350) {
        let timer;
        const debounced = (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), wait);
        };
        debounced.cancel = () => clearTimeout(timer);
        return debounced;
    }

    const DATE = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" });
    function formatDate(iso) {
        const date = new Date(iso);
        return Number.isNaN(date.getTime()) ? "" : DATE.format(date);
    }

    function initials(name) {
        const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return "?";
        return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
    }

    // Show the right message for a failed request. Returns true if it was shown.
    function notifyError(error, fallback = "Something went wrong. Please try again.") {
        if (error?.aborted) return false;
        const toast = ui.toast;
        if (error?.status === 401) toast.error("Unauthorized", "Your session ended. Please log in again.");
        else if (error?.status === 403) toast.error("Not allowed", error.message || "You don't have permission to do that.");
        else if (error?.status === 404) toast.error("Not found", error.message || "That item no longer exists.");
        else if (error?.status === 413) toast.error("File too large", error.message);
        else if (error?.code === "NETWORK") toast.error("Network error", error.message);
        else toast.error("Something went wrong", error?.message || fallback);
        return true;
    }

    ui.utils = { esc, debounce, formatDate, initials, notifyError };
})();
