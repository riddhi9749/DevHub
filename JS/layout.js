// Page chrome shared by the dashboard, profile and messages pages: the mobile sidebar drawer.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});

    ui.layout = {
        initDrawer() {
            const sidebar = document.getElementById("sidebar");
            const overlay = document.getElementById("overlay");
            const toggle = document.getElementById("sidebar-toggle");
            if (!sidebar || !overlay || !toggle) return { close() {} };

            const set = (open) => {
                sidebar.classList.toggle("open", open);
                overlay.classList.toggle("open", open);
                toggle.setAttribute("aria-expanded", String(open));
            };
            toggle.addEventListener("click", () => set(!sidebar.classList.contains("open")));
            overlay.addEventListener("click", () => set(false));
            document.addEventListener("keydown", (event) => { if (event.key === "Escape") set(false); });
            return { close: () => set(false) };
        }
    };
})();
