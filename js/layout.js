// Page chrome shared by the dashboard, profile, messages and settings pages: the mobile sidebar drawer and the topbar avatar.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});

    // Shows the picture (or the initials) of the logged-in user in the topbar. Reads the saved login by default.
    function paintTopbarAvatar(person) {
        const el = document.getElementById("topbar-avatar");
        const user = person || window.DevHub?.session.getUser();
        if (!el || !user?.fullName) return;
        el.replaceChildren();
        if (user.avatar) {
            const img = document.createElement("img");
            img.alt = "";
            img.referrerPolicy = "no-referrer";
            img.src = user.avatar;
            img.addEventListener("error", () => { el.textContent = ui.utils.initials(user.fullName); }, { once: true });
            el.append(img);
        } else {
            el.textContent = ui.utils.initials(user.fullName);
        }
    }

    ui.layout = {
        paintTopbarAvatar,
        initDrawer() {
            const sidebar = document.getElementById("sidebar");
            const overlay = document.getElementById("overlay");
            const toggle = document.getElementById("sidebar-toggle");
            paintTopbarAvatar();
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
