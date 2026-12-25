// Toast notifications: DevHubUI.toast.success("Saved"), .error(), .warning(), .info()
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});
    const DURATION = { success: 3500, info: 3500, warning: 5000, error: 6000 };
    const MAX_VISIBLE = 4;

    const ICONS = {
        success: '<path d="m5 12 5 5 9-10"/>',
        error: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.500v.01"/>',
        warning: '<path d="M12 4 2.500 20h19z"/><path d="M12 10v4M12 17v.01"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>'
    };

    function region() {
        let node = document.getElementById("toast-region");
        if (!node) {
            node = document.createElement("div");
            node.id = "toast-region";
            node.className = "toast-region";
            node.setAttribute("role", "region");
            node.setAttribute("aria-label", "Notifications");
            document.body.append(node);
        }
        return node;
    }

    function dismiss(node) {
        if (!node.isConnected || node.dataset.leaving) return;
        node.dataset.leaving = "true";
        node.classList.add("leaving");
        setTimeout(() => node.remove(), 200);
    }

    function show(type, title, message = "") {
        const host = region();
        // The same message twice in a row (for example a retry loop) shows once
        const key = `${type}|${title}|${message}`;
        const existing = [...host.children].find((child) => child.dataset.key === key && !child.dataset.leaving);
        if (existing) {
            existing.classList.remove("pulse");
            void existing.offsetWidth; // restarts the animation
            existing.classList.add("pulse");
            return existing;
        }
        while (host.children.length >= MAX_VISIBLE) host.firstElementChild.remove();

        const node = document.createElement("div");
        node.className = `toast toast-${type}`;
        node.dataset.key = key;
        node.setAttribute("role", type === "error" ? "alert" : "status");

        const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        icon.setAttribute("viewBox", "0 0 24 24");
        icon.setAttribute("class", "icon");
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = ICONS[type];

        const text = document.createElement("div");
        text.className = "toast-text";
        const strong = document.createElement("strong");
        strong.textContent = title;
        text.append(strong);
        if (message) {
            const detail = document.createElement("span");
            detail.textContent = message;
            text.append(detail);
        }

        const close = document.createElement("button");
        close.type = "button";
        close.className = "toast-close";
        close.setAttribute("aria-label", "Dismiss notification");
        close.textContent = "×";
        close.addEventListener("click", () => dismiss(node));

        node.append(icon, text, close);
        host.append(node);

        // The countdown pauses while the pointer or keyboard focus is on the toast, so it can be read
        let timer = 0;
        const arm = () => { clearTimeout(timer); timer = setTimeout(() => dismiss(node), DURATION[type]); };
        const hold = () => clearTimeout(timer);
        node.addEventListener("mouseenter", hold);
        node.addEventListener("mouseleave", arm);
        node.addEventListener("focusin", hold);
        node.addEventListener("focusout", arm);
        arm();
        return node;
    }

    ui.toast = {
        success: (title, message) => show("success", title, message),
        error: (title, message) => show("error", title, message),
        warning: (title, message) => show("warning", title, message),
        info: (title, message) => show("info", title, message)
    };
})();
