// The notification bell: badge, dropdown, mark as read, mark all as read, automatic refresh.
// Works on any page that has a #notify-btn in its top bar.
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, timeAgo, notifyError } = ui.utils;
    const render = ui.render;

    const button = document.getElementById("notify-btn");
    if (!button || !session.isLoggedIn()) return;

    const POLL_MS = 30000;
    const ON_MESSAGES_PAGE = /messages\.html$/.test(window.location.pathname);

    let items = [];
    let unread = 0;
    let loaded = false;
    let failed = "";
    let open = false;

    // ===== Markup: wrap the existing bell button, add a badge and the dropdown =====
    const wrap = document.createElement("div");
    wrap.className = "notify-wrap";
    button.before(wrap);
    wrap.append(button);

    button.setAttribute("aria-haspopup", "true");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "notify-panel");

    const badge = document.createElement("span");
    badge.className = "notify-badge";
    badge.hidden = true;
    badge.setAttribute("aria-hidden", "true");
    button.append(badge);

    const panel = document.createElement("div");
    panel.className = "notify-panel panel";
    panel.id = "notify-panel";
    panel.hidden = true;
    panel.setAttribute("role", "region");
    panel.setAttribute("aria-label", "Notifications");
    panel.innerHTML = `<div class="notify-head">
            <h2>Notifications</h2>
            <button type="button" class="ghost-btn small" id="notify-read-all">Mark all as read</button>
        </div>
        <div class="notify-body" id="notify-body" aria-live="polite"></div>`;
    wrap.append(panel);

    const body = panel.querySelector("#notify-body");
    const readAll = panel.querySelector("#notify-read-all");

    // ===== Text and links for each kind of notification =====
    function describe(n) {
        const who = `<strong>${esc(n.actor.name)}</strong>`;
        const title = n.project ? `<strong>${esc(n.project.title)}</strong>` : "your project";
        switch (n.type) {
            case "follow": return `${who} started following you`;
            case "like": return `${who} liked ${title}`;
            case "save": return `${who} saved ${title}`;
            default: return n.count > 1 ? `${who} sent you ${n.count} new messages` : `${who} sent you a message`;
        }
    }

    function plain(n) {
        const div = document.createElement("div");
        div.innerHTML = describe(n);
        return div.textContent;
    }

    function destination(n) {
        if (n.type === "follow") return `profile.html?id=${encodeURIComponent(n.actor.id)}`;
        if (n.type === "message") return `messages.html?c=${encodeURIComponent(n.conversationId)}`;
        return "dashboard.html#my-projects";
    }

    // ===== Rendering =====
    function paintBadge() {
        badge.hidden = unread === 0;
        badge.textContent = unread > 99 ? "99+" : String(unread);
        button.setAttribute("aria-label", unread ? `Notifications, ${unread} unread` : "Notifications");
        readAll.disabled = unread === 0;
    }

    function paintList() {
        if (!loaded && !failed) {
            body.innerHTML = '<div class="notify-state"><span class="spinner" role="presentation"></span><span class="muted">Loading…</span></div>';
        } else if (failed && !items.length) {
            body.innerHTML = `<div class="notify-state"><p class="muted">${esc(failed)}</p><button type="button" class="secondary-btn small" id="notify-retry">Try again</button></div>`;
        } else if (!items.length) {
            body.innerHTML = `<div class="notify-state"><span class="state-icon">${render.svg(render.ICONS.bell)}</span><strong>You're all caught up</strong><p class="muted">New follows, likes, saves and messages show up here.</p></div>`;
        } else {
            body.innerHTML = `<ul class="notify-list">${items.map((n) => `<li>
                <a class="notify-item${n.read ? "" : " unread"}" href="${esc(destination(n))}" data-id="${esc(n.id)}">
                    ${render.avatar(n.actor.name, n.actor.avatar, "small")}
                    <span class="notify-text"><span>${describe(n)}</span><time datetime="${esc(n.createdAt)}">${esc(timeAgo(n.createdAt))}</time></span>
                    ${n.read ? "" : '<span class="notify-dot" aria-label="Unread"></span>'}
                </a></li>`).join("")}</ul>`;
        }
        paintBadge();
    }

    // ===== Data =====
    async function refresh() {
        try {
            const result = await api.getNotifications({ limit: 20 });
            items = result.items;
            unread = result.unreadCount;
            failed = "";
        } catch (error) {
            if (error.aborted) return;
            failed = error.message;
        }
        loaded = true;
        paintList();
    }

    async function markRead(id) {
        const target = items.find((n) => n.id === id);
        if (!target || target.read) return;
        target.read = true;
        unread = Math.max(unread - 1, 0);
        paintList();
        try {
            const result = await api.markNotificationRead(id);
            unread = result.unreadCount;
            paintBadge();
        } catch (error) {
            target.read = false;
            unread += 1;
            paintList();
            notifyError(error);
        }
    }

    async function markAllRead() {
        const before = items.map((n) => n.read);
        const beforeCount = unread;
        items.forEach((n) => { n.read = true; });
        unread = 0;
        paintList();
        try {
            await api.markAllNotificationsRead();
        } catch (error) {
            items.forEach((n, i) => { n.read = before[i]; });
            unread = beforeCount;
            paintList();
            notifyError(error);
        }
    }

    // ===== Open and close =====
    function setOpen(value, { focus = false } = {}) {
        open = value;
        panel.hidden = !value;
        button.setAttribute("aria-expanded", String(value));
        if (value) refresh();
        else if (focus) button.focus();
    }

    button.addEventListener("click", () => setOpen(!open));
    readAll.addEventListener("click", markAllRead);
    document.addEventListener("click", (event) => { if (open && !wrap.contains(event.target)) setOpen(false); });
    document.addEventListener("keydown", (event) => { if (open && event.key === "Escape") setOpen(false, { focus: true }); });

    body.addEventListener("click", async (event) => {
        if (event.target.closest("#notify-retry")) { failed = ""; loaded = false; paintList(); refresh(); return; }
        const link = event.target.closest(".notify-item");
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        const href = link.getAttribute("href");
        await Promise.race([markRead(link.dataset.id), new Promise((resolve) => setTimeout(resolve, 1200))]);
        if (new URL(href, window.location.href).href === window.location.href) { setOpen(false); return; }
        window.location.href = href;
    });

    // ===== Live updates: socket push, a 30 second refresh and a refresh when the tab comes back =====
    ui.realtime?.on("notification:new", ({ notification, unreadCount }) => {
        if (!notification) return;
        const parsed = api.parseNotification(notification);
        if (!parsed) return;
        const existing = items.findIndex((n) => n.id === parsed.id);
        if (existing !== -1) items.splice(existing, 1); // a folded message notification moves to the top
        items.unshift(parsed);
        items = items.slice(0, 20);
        unread = Number.isInteger(unreadCount) ? unreadCount : unread + 1;
        loaded = true;
        paintList();

        const normalized = items[0];
        if (!(ON_MESSAGES_PAGE && normalized.type === "message")) ui.toast.info("New notification", plain(normalized));
    });

    setInterval(() => { if (document.visibilityState === "visible") refresh(); }, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(); });
    window.addEventListener("online", refresh);

    paintList();
    refresh();

    // Lets the messages page keep the bell in step when a conversation is opened
    ui.notifications = { refresh };
})();
