// Messages page: conversation list, chat window, live delivery and online status.
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, debounce, timeAgo, formatTime, dayLabel, sameDay, notifyError } = ui.utils;
    const render = ui.render;

    if (!session.isLoggedIn()) return; // session-guard.js is already redirecting to the login page

    const $ = (selector, root = document) => root.querySelector(selector);
    const OBJECT_ID = /^[a-f\d]{24}$/i;
    const MAX_LENGTH = 2000;
    const me = session.getUser()?.id || "";

    const els = {
        chat: $("#chat"), list: $("#conv-list"), filter: $("#conv-filter"), conn: $("#conn-status"),
        empty: $("#chat-empty"), panel: $("#chat-panel"), back: $("#chat-back"),
        headAvatar: $("#chat-avatar"), headName: $("#chat-name"), headStatus: $("#chat-status"),
        scroll: $("#chat-scroll"), older: $("#load-older"), messages: $("#chat-messages"),
        composer: $("#composer"), input: $("#composer-input"), send: $("#send-btn"), count: $("#composer-count"), error: $("#composer-error")
    };

    let conversations = [];
    let activeId = "";
    let messages = [];
    let hasMore = false;
    let sending = false;
    let loadingMessages = 0; // a counter, so a slow old request cannot overwrite a newer one
    let wasDisconnected = false;

    const active = () => conversations.find((c) => c.id === activeId) || null;
    ui.layout.initDrawer();
    if (session.getUser()?.fullName) $("#topbar-avatar").textContent = ui.utils.initials(session.getUser().fullName);

    // ===== Online status =====
    function statusOf(person) {
        if (person.online) return { text: "Online", online: true };
        return { text: person.lastSeenAt ? `Last seen ${timeAgo(person.lastSeenAt)}` : "Offline", online: false };
    }

    function avatarWithDot(person, size) {
        return `<span class="avatar-wrap">${render.avatar(person.name, person.avatar, size)}<span class="status-dot${person.online ? " online" : ""}" title="${person.online ? "Online" : "Offline"}"></span></span>`;
    }

    // ===== Conversation list =====
    function paintList() {
        const term = els.filter.value.trim().toLowerCase();
        const shown = conversations.filter((c) => !term || c.participant.name.toLowerCase().includes(term));

        if (!conversations.length) {
            els.list.innerHTML = `<li class="list-state"><span class="state-icon">${render.svg(render.ICONS.chat)}</span><strong>No conversations yet</strong><p class="muted">Open a developer's profile and press <em>Message</em> to say hello.</p><a class="primary-btn" href="dashboard.html#explore">Find developers</a></li>`;
        } else if (!shown.length) {
            els.list.innerHTML = '<li class="list-state"><p class="muted">No conversations match your search.</p></li>';
        } else {
            els.list.innerHTML = shown.map((c) => {
                const last = c.lastMessage;
                const preview = last ? `${last.senderId === me ? "You: " : ""}${last.text}` : "No messages yet";
                return `<li><button type="button" class="conv-item${c.id === activeId ? " active" : ""}" data-id="${esc(c.id)}" ${c.id === activeId ? 'aria-current="true"' : ""}>
                    ${avatarWithDot(c.participant, "")}
                    <span class="conv-text">
                        <span class="conv-top"><strong>${esc(c.participant.name)}</strong><time>${last ? esc(timeAgo(last.createdAt)) : ""}</time></span>
                        <span class="conv-preview${c.unread ? " unread" : ""}">${esc(preview)}</span>
                    </span>
                    ${c.unread ? `<span class="unread-badge" aria-label="${c.unread} unread">${c.unread > 99 ? "99+" : c.unread}</span>` : ""}
                </button></li>`;
            }).join("");
        }
        els.list.setAttribute("aria-busy", "false");
    }

    const sortConversations = () => conversations.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    function upsertConversation(conversation) {
        const index = conversations.findIndex((c) => c.id === conversation.id);
        if (index === -1) conversations.push(conversation);
        else conversations[index] = { ...conversations[index], ...conversation };
        sortConversations();
    }

    async function loadConversations({ quiet = false } = {}) {
        if (!quiet) els.list.innerHTML = Array.from({ length: 5 }, () => '<li class="conv-skeleton" aria-hidden="true"><span class="skel-circle"></span><span class="skel-lines"><span class="line w60"></span><span class="line"></span></span></li>').join("");
        try {
            conversations = await api.getConversations();
            sortConversations();
            paintList();
        } catch (error) {
            if (error.aborted) return;
            if (!quiet || !conversations.length) {
                els.list.innerHTML = `<li class="list-state"><p class="muted">${esc(error.message)}</p><button type="button" class="secondary-btn" data-action="retry-list">Try again</button></li>`;
            }
            if (quiet) notifyError(error);
        }
    }

    // ===== Chat header =====
    function paintHeader() {
        const conversation = active();
        if (!conversation) return;
        const person = conversation.participant;
        const status = statusOf(person);
        els.headAvatar.innerHTML = avatarWithDot(person, "");
        els.headName.textContent = person.name;
        els.headName.href = `profile.html?id=${encodeURIComponent(person.id)}`;
        els.headStatus.textContent = status.text;
        els.headStatus.classList.toggle("online", status.online);
    }

    // ===== Messages =====
    const nearBottom = () => els.scroll.scrollHeight - els.scroll.scrollTop - els.scroll.clientHeight < 80;
    const scrollToBottom = () => { els.scroll.scrollTop = els.scroll.scrollHeight; };

    function paintMessages() {
        if (!messages.length) {
            els.messages.innerHTML = `<div class="thread-empty"><span class="state-icon">${render.svg(render.ICONS.chat)}</span><strong>Say hello</strong><p class="muted">Send the first message to start the conversation.</p></div>`;
            return;
        }
        const lastMine = [...messages].reverse().find((m) => m.senderId === me);
        let html = "";
        let previous = null;
        for (const message of messages) {
            if (!previous || !sameDay(new Date(previous.createdAt), new Date(message.createdAt))) {
                html += `<div class="day-sep"><span>${esc(dayLabel(message.createdAt))}</span></div>`;
            }
            const mine = message.senderId === me;
            html += `<div class="bubble-row ${mine ? "mine" : "theirs"}${previous && previous.senderId === message.senderId ? " cont" : ""}">
                <div class="bubble"><p>${esc(message.text)}</p><time datetime="${esc(message.createdAt)}">${esc(formatTime(message.createdAt))}</time></div>
                ${mine && lastMine && lastMine.id === message.id && message.read ? '<span class="seen">Seen</span>' : ""}
            </div>`;
            previous = message;
        }
        els.messages.innerHTML = html;
    }

    function repaintKeepingScroll({ forceBottom = false } = {}) {
        const stick = forceBottom || nearBottom();
        paintMessages();
        if (stick) scrollToBottom();
    }

    async function openConversation(id, { focus = true } = {}) {
        const conversation = conversations.find((c) => c.id === id);
        if (!conversation) return;

        activeId = id;
        messages = [];
        hasMore = false;
        els.older.hidden = true;
        els.chat.dataset.view = "chat";
        els.empty.hidden = true;
        els.panel.hidden = false;
        els.messages.innerHTML = '<div class="thread-loading"><span class="spinner big" role="presentation"></span><span class="muted">Loading messages…</span></div>';
        els.error.textContent = "";
        paintHeader();
        paintList();
        history.replaceState(null, "", `messages.html?c=${encodeURIComponent(id)}`);

        const ticket = ++loadingMessages;
        try {
            const result = await api.getMessages(id, { limit: 30 });
            if (ticket !== loadingMessages || activeId !== id) return;
            messages = result.items;
            hasMore = result.hasMore;
            els.older.hidden = !hasMore;
            paintMessages();
            scrollToBottom();
            markActiveRead();
        } catch (error) {
            if (ticket !== loadingMessages) return;
            els.messages.innerHTML = `<div class="thread-empty"><p class="muted">${esc(error.message)}</p><button type="button" class="secondary-btn" data-action="retry-thread">Try again</button></div>`;
            if (error.status === 403 || error.status === 404) notifyError(error);
        }
        if (focus && window.matchMedia("(min-width: 861px)").matches) els.input.focus();
    }

    async function loadOlder() {
        if (!hasMore || !messages.length) return;
        els.older.disabled = true;
        const id = activeId;
        const height = els.scroll.scrollHeight;
        try {
            const result = await api.getMessages(id, { before: messages[0].id, limit: 30 });
            if (activeId !== id) return;
            messages = [...result.items, ...messages];
            hasMore = result.hasMore;
            els.older.hidden = !hasMore;
            paintMessages();
            els.scroll.scrollTop = els.scroll.scrollHeight - height; // stay on the message you were reading
        } catch (error) {
            notifyError(error);
        } finally {
            els.older.disabled = false;
        }
    }

    // The other person's messages in the open conversation count as read once you can see them
    const markActiveRead = debounce(async () => {
        const conversation = active();
        if (!conversation || document.visibilityState !== "visible") return;
        const hadUnread = conversation.unread > 0;
        conversation.unread = 0;
        paintList();
        try {
            await api.markConversationRead(conversation.id);
            if (hadUnread) ui.notifications?.refresh();
        } catch (error) { /* the badge simply comes back on the next refresh */ }
    }, 150);

    function addMessage(message) {
        if (messages.some((m) => m.id === message.id)) return;
        messages.push(message);
        repaintKeepingScroll({ forceBottom: message.senderId === me });
    }

    // ===== Sending =====
    function autosize() {
        els.input.style.height = "auto";
        els.input.style.height = `${Math.min(els.input.scrollHeight, 140)}px`;
    }

    function updateComposer() {
        const length = els.input.value.length;
        els.count.textContent = length > MAX_LENGTH - 300 ? `${length}/${MAX_LENGTH}` : "";
        els.send.disabled = sending || !els.input.value.trim();
        autosize();
    }

    async function sendMessage() {
        const text = els.input.value.trim();
        const conversation = active();
        if (!text || !conversation || sending) return;
        if (text.length > MAX_LENGTH) { els.error.textContent = `Messages can be up to ${MAX_LENGTH} characters.`; return; }

        sending = true;
        els.error.textContent = "";
        els.send.setAttribute("aria-busy", "true");
        updateComposer();

        try {
            const message = await api.sendMessage(conversation.id, text);
            els.input.value = "";
            applyNewMessage(message, { fromMe: true });
            addMessage(message);
        } catch (error) {
            els.error.textContent = error.fields?.text || error.message;
            if (error.status === 429 || error.status === 403 || error.code === "NETWORK") notifyError(error);
        } finally {
            sending = false;
            els.send.removeAttribute("aria-busy");
            updateComposer();
            els.input.focus();
        }
    }

    // Keep the list preview, order and unread counters in step with a new message
    function applyNewMessage(message, { fromMe = false } = {}) {
        const conversation = conversations.find((c) => c.id === message.conversationId);
        if (!conversation) return false;
        conversation.lastMessage = { text: message.text, senderId: message.senderId, createdAt: message.createdAt };
        conversation.updatedAt = message.createdAt;
        if (!fromMe && !(message.conversationId === activeId && document.visibilityState === "visible")) conversation.unread += 1;
        sortConversations();
        paintList();
        return true;
    }

    els.composer.addEventListener("submit", (event) => { event.preventDefault(); sendMessage(); });
    els.input.addEventListener("input", () => { els.error.textContent = ""; updateComposer(); });
    els.input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) { event.preventDefault(); sendMessage(); }
    });

    // ===== Clicks =====
    els.list.addEventListener("click", (event) => {
        const item = event.target.closest(".conv-item");
        if (item) { openConversation(item.dataset.id); return; }
        if (event.target.closest('[data-action="retry-list"]')) loadConversations();
    });
    els.messages.addEventListener("click", (event) => {
        if (event.target.closest('[data-action="retry-thread"]')) openConversation(activeId);
    });
    els.older.addEventListener("click", loadOlder);
    els.filter.addEventListener("input", paintList);
    els.back.addEventListener("click", () => {
        activeId = "";
        els.chat.dataset.view = "list";
        els.panel.hidden = true;
        els.empty.hidden = false;
        history.replaceState(null, "", "messages.html");
        paintList();
    });

    // ===== Live events =====
    const rt = ui.realtime;
    rt.on("message:new", async ({ message: raw }) => {
        const message = api.parseMessage(raw);
        if (!message) return;
        const known = applyNewMessage(message, { fromMe: message.senderId === me });
        if (!known) { await loadConversations({ quiet: true }); return; } // a brand-new conversation
        if (message.conversationId === activeId) {
            addMessage(message);
            if (message.senderId !== me) markActiveRead();
        }
    });

    rt.on("messages:read", ({ conversationId, readerId }) => {
        if (readerId === me) {
            const conversation = conversations.find((c) => c.id === conversationId);
            if (conversation && conversation.unread) { conversation.unread = 0; paintList(); } // read in another tab
        } else if (conversationId === activeId) {
            messages.forEach((m) => { if (m.senderId === me) m.read = true; });
            repaintKeepingScroll();
        }
    });

    rt.on("presence:update", ({ userId, online, lastSeenAt }) => {
        const conversation = conversations.find((c) => c.participant.id === userId);
        if (!conversation) return;
        conversation.participant.online = Boolean(online);
        if (lastSeenAt) conversation.participant.lastSeenAt = lastSeenAt;
        paintList();
        if (conversation.id === activeId) paintHeader();
    });

    rt.on("status", async ({ connected }) => {
        els.conn.hidden = connected;
        if (!connected) { wasDisconnected = true; return; }
        if (wasDisconnected) { // catch up on anything missed while offline
            wasDisconnected = false;
            await loadConversations({ quiet: true });
            const conversation = active();
            if (conversation) {
                try {
                    const result = await api.getMessages(conversation.id, { limit: 30 });
                    messages = result.items;
                    hasMore = result.hasMore;
                    els.older.hidden = !hasMore;
                    repaintKeepingScroll();
                    markActiveRead();
                } catch (error) { /* shown on the next action */ }
            }
        }
    });

    // "Last seen 5 min ago" and the times in the list move on while the page stays open
    setInterval(() => { paintList(); if (active()) paintHeader(); }, 60000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && activeId) markActiveRead(); });

    // ===== Start =====
    async function start() {
        rt.connect();
        await loadConversations();

        const params = new URLSearchParams(window.location.search);
        const person = params.get("user");
        const requested = params.get("c");

        if (person && OBJECT_ID.test(person)) {
            try {
                const conversation = await api.startConversation(person); // returns the existing one if there is one
                upsertConversation(conversation);
                paintList();
                await openConversation(conversation.id);
            } catch (error) {
                notifyError(error);
                history.replaceState(null, "", "messages.html");
            }
        } else if (requested && OBJECT_ID.test(requested) && conversations.some((c) => c.id === requested)) {
            await openConversation(requested);
        } else if (requested) {
            ui.toast.error("Conversation not found", "That conversation doesn't exist or isn't yours.");
            history.replaceState(null, "", "messages.html");
        }
    }

    updateComposer();
    start();
})();
