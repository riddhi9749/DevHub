// Profile page: shows any developer's public profile (profile.html?id=...) or your own (no id).
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, initials, formatDate, notifyError } = ui.utils;
    const render = ui.render;

    if (!session.isLoggedIn()) return; // session-guard.js is already redirecting to the login page

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
    const OBJECT_ID = /^[a-f\d]{24}$/i;
    const PAGE_SIZE = 6;

    const me = session.getUser();
    const requested = new URLSearchParams(window.location.search).get("id");
    const profileId = requested && OBJECT_ID.test(requested) ? requested : (!requested ? me?.id : "");

    const registry = new Map();
    let profile = null;
    let page = 1;
    let controller = null;

    const stateBox = $("#profile-state");
    const content = $("#profile-content");
    const grid = $("#pf-grid");
    const pager = $("#pf-pager");

    // ===== Page chrome: avatar, sidebar drawer, notifications =====
    const topAvatar = $("#topbar-avatar");
    if (me?.fullName) topAvatar.textContent = initials(me.fullName);

    ui.layout.initDrawer();
    ui.realtime.connect(); // live notifications for the bell

    // ===== Loading and error states =====
    function showState(html) {
        stateBox.innerHTML = html;
        content.hidden = true;
    }
    const messageState = (title, text, retry) => `<div class="state-box" role="alert">
        <span class="state-icon danger">${render.svg(render.ICONS.alert)}</span>
        <h3>${esc(title)}</h3><p class="muted">${esc(text)}</p>
        ${retry ? '<button type="button" class="secondary-btn" data-action="retry-profile">Try again</button>' : '<a class="primary-btn" href="dashboard.html">Back to dashboard</a>'}
    </div>`;

    // ===== Profile =====
    function paintStats() {
        for (const node of $$("[data-pf]")) node.textContent = String(profile[node.dataset.pf] ?? 0);
    }

    function paintActions() {
        const box = $("#pf-actions");
        if (profile.isOwner) {
            box.innerHTML = `<button type="button" class="secondary-btn" id="edit-profile-btn">${render.svg(render.ICONS.edit)}Edit profile</button>`;
            $("#edit-profile-btn").addEventListener("click", openEditor);
        } else {
            box.innerHTML = `<a class="secondary-btn" href="messages.html?user=${encodeURIComponent(profile.id)}">${render.svg(render.ICONS.chat)}Message</a><button type="button" class="follow-btn large" data-action="follow" data-author="${esc(profile.id)}" aria-pressed="${profile.isFollowing}">${render.followContent(profile.isFollowing)}</button>`;
        }
        $("#pf-add").hidden = !profile.isOwner;
    }

    function paintProfile() {
        document.title = `${profile.name} | DevHub`;
        $("#pf-avatar").innerHTML = render.avatar(profile.name, profile.avatar, "huge");
        $("#pf-name").textContent = profile.name;
        const joined = formatDate(profile.joined);
        $("#pf-joined").textContent = joined ? `Joined ${joined}` : "";
        const bio = $("#pf-bio");
        bio.textContent = profile.bio || (profile.isOwner ? "Add a short bio so people know what you build." : "This developer hasn't added a bio yet.");
        bio.classList.toggle("is-empty", !profile.bio);
        $("#pf-skills").innerHTML = profile.skills.map((skill) => `<li>${esc(skill)}</li>`).join("");
        $("#pf-links").innerHTML = [
            profile.github ? `<a class="profile-link" href="${esc(profile.github)}" target="_blank" rel="noopener noreferrer">${render.svg(render.ICONS.github)}GitHub</a>` : "",
            profile.linkedin ? `<a class="profile-link" href="${esc(profile.linkedin)}" target="_blank" rel="noopener noreferrer">${render.svg(render.ICONS.linkedin)}LinkedIn</a>` : ""
        ].join("");
        paintStats();
        paintActions();
        $$(".side-link").forEach((link) => link.removeAttribute("aria-current"));
        const own = $("#side-profile");
        own.classList.toggle("active", profile.isOwner);
        if (profile.isOwner) own.setAttribute("aria-current", "page");
        stateBox.innerHTML = "";
        content.hidden = false;
    }

    async function loadProfile({ quiet = false } = {}) {
        if (!profileId) { showState(messageState("Profile not found", "That profile link isn't valid.")); return false; }
        if (!quiet) showState('<div class="state-box" role="status"><span class="spinner big" aria-hidden="true"></span><p class="muted">Loading profile…</p></div>');
        try {
            profile = await api.getUser(profileId);
            paintProfile();
            return true;
        } catch (error) {
            if (error.aborted) return false;
            if (!quiet) showState(error.status === 404 || error.status === 400
                ? messageState("Developer not found", "This profile doesn't exist or was deleted.")
                : messageState("We couldn't load this profile", error.message, true));
            else notifyError(error);
            return false;
        }
    }

    // ===== This developer's projects =====
    async function loadProjects() {
        controller?.abort();
        controller = new AbortController();
        const { signal } = controller;
        grid.setAttribute("aria-busy", "true");
        grid.classList.toggle("is-loading", Boolean(grid.children.length));
        if (!grid.children.length) grid.innerHTML = render.skeletonCards(3);

        try {
            const { items, meta } = await api.getProjects({ author: profileId, sort: "latest", page, limit: PAGE_SIZE }, { signal });
            if (signal.aborted) return;
            if (!items.length && meta.total > 0 && page > meta.pages) { page = meta.pages; return loadProjects(); }
            items.forEach((item) => registry.set(item.id, item));
            grid.innerHTML = items.length
                ? items.map(render.projectCard).join("")
                : render.emptyState(profile?.isOwner
                    ? { title: "You haven't added any projects yet", text: "Share your first project to build your portfolio.", actionLabel: "Add your first project", action: "add-project" }
                    : { title: "No projects yet", text: "This developer hasn't shared a project yet." });
            pager.innerHTML = render.pagination(meta);
            pager.hidden = meta.pages <= 1;
        } catch (error) {
            if (error.aborted || signal.aborted) return;
            grid.innerHTML = render.errorState(error.message);
            pager.hidden = true;
        } finally {
            if (!signal.aborted) {
                grid.setAttribute("aria-busy", "false");
                grid.classList.remove("is-loading");
            }
        }
    }

    pager.addEventListener("click", (event) => {
        const button = event.target.closest("[data-page]");
        if (!button || button.disabled) return;
        page = Number(button.dataset.page);
        loadProjects();
        $("#pf-projects-title").scrollIntoView({ behavior: "smooth", block: "start" });
    });

    // ===== Like, save, follow, add, edit and delete =====
    ui.actions.init({
        registry,
        async onChange(change) {
            if (["create", "edit", "delete"].includes(change.type)) {
                await Promise.all([loadProfile({ quiet: true }), loadProjects()]);
            } else if (change.type === "like") {
                if (await loadProfile({ quiet: true })) paintStats();
            } else if (change.type === "follow" && profile && change.authorId === profile.id) {
                profile.isFollowing = change.following;
                profile.followers = change.followersCount;
                paintStats();
                $$(`[data-action="follow"][data-author="${CSS.escape(profile.id)}"]`).forEach((node) => node.setAttribute("aria-pressed", String(change.following)));
            }
        }
    });

    document.addEventListener("click", (event) => {
        const target = event.target.closest("[data-action]");
        if (!target) return;
        if (target.dataset.action === "retry-profile") start();
        else if (target.dataset.action === "retry") loadProjects();
    });

    // ===== Edit profile dialog (owner only) =====
    const dialog = $("#profile-modal");
    const form = $("#profile-form");
    const submit = $("#profile-submit");
    const spinner = $(".btn-spinner", submit);
    const label = $(".btn-label", submit);
    const mainError = $("#profile-form-error");
    let saving = false;

    const field = (name) => form.elements[name];
    const setError = (name, message) => {
        field(name).setAttribute("aria-invalid", String(Boolean(message)));
        $(`#ep-${name}-error`).textContent = message || (name === "skills" ? "Separate with commas (up to 20)." : "");
    };
    const isHttpUrl = (value) => { try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; } };
    const toList = (value) => {
        const seen = new Set();
        return value.split(",").map((item) => item.trim()).filter((item) => item && !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()));
    };

    const validators = {
        fullName: (v) => (v.trim().length < 2 ? "Enter your full name." : v.trim().length > 80 ? "Use 80 characters or fewer." : ""),
        bio: (v) => (v.length > 300 ? "Use 300 characters or fewer." : ""),
        skills: (v) => { const list = toList(v); return list.length > 20 ? "Add 20 skills or fewer." : list.some((s) => s.length > 30) ? "Each skill must be 30 characters or fewer." : ""; },
        github: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://"),
        linkedin: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://"),
        profileImage: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://")
    };

    const validateField = (name) => {
        const message = validators[name](field(name).value);
        setError(name, message);
        return !message;
    };

    function setSaving(value) {
        saving = value;
        submit.disabled = value;
        $("#profile-cancel").disabled = value;
        spinner.hidden = !value;
        label.textContent = value ? "Saving…" : "Save changes";
    }

    function openEditor() {
        if (!profile?.isOwner) return;
        form.reset();
        for (const name of Object.keys(validators)) setError(name, "");
        mainError.textContent = "";
        field("fullName").value = profile.name;
        field("bio").value = profile.bio;
        field("skills").value = profile.skills.join(", ");
        field("github").value = profile.github;
        field("linkedin").value = profile.linkedin;
        field("profileImage").value = profile.avatar;
        $("#ep-bio-count").textContent = `${profile.bio.length}/300`;
        setSaving(false);
        dialog.showModal();
        field("fullName").focus();
    }

    const closeEditor = () => { if (!saving) dialog.close(); };
    $("#profile-close").addEventListener("click", closeEditor);
    $("#profile-cancel").addEventListener("click", closeEditor);
    dialog.addEventListener("click", (event) => { if (event.target === dialog) closeEditor(); });
    dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });

    for (const name of Object.keys(validators)) {
        field(name).addEventListener("blur", () => validateField(name));
        field(name).addEventListener("input", () => {
            if (field(name).getAttribute("aria-invalid") === "true") validateField(name);
            if (name === "bio") $("#ep-bio-count").textContent = `${field("bio").value.length}/300`;
        });
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (saving) return;
        mainError.textContent = "";
        if (Object.keys(validators).map(validateField).includes(false)) {
            form.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        setSaving(true);
        try {
            await api.updateProfile({
                fullName: field("fullName").value.trim(),
                bio: field("bio").value.trim(),
                skills: toList(field("skills").value),
                github: field("github").value.trim(),
                linkedin: field("linkedin").value.trim(),
                profileImage: field("profileImage").value.trim()
            });
            setSaving(false);
            dialog.close();
            ui.toast.success("Profile updated", "Your changes were saved.");
            if (me) topAvatar.textContent = initials(field("fullName").value);
            await Promise.all([loadProfile({ quiet: true }), loadProjects()]);
        } catch (error) {
            setSaving(false);
            if (error.fields) {
                for (const [name, message] of Object.entries(error.fields)) if (validators[name]) setError(name, message);
                form.querySelector('[aria-invalid="true"]')?.focus();
            }
            mainError.textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
            if ([401, 403].includes(error.status) || error.code === "NETWORK") notifyError(error);
        }
    });

    // ===== Start =====
    async function start() {
        page = 1;
        if (await loadProfile()) loadProjects();
    }
    start();
})();
