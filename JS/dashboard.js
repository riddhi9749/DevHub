// Dashboard controller: views, lists (search, filters, sort, pagination), stats and project actions.
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, debounce, initials, notifyError } = ui.utils;
    const render = ui.render;

    const PAGE_SIZE = 9;
    const VIEWS = ["overview", "my-projects", "explore"];
    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

    // Every project the page has loaded, so Edit can prefill without another request
    const registry = new Map();
    const remember = (items) => items.forEach((item) => registry.set(item.id, item));

    // ===== Lists: My Projects and Explore share one implementation =====
    function createList(root, scope) {
        root.innerHTML = render.listShell(scope);
        const els = {
            search: $(".f-search", root), tech: $(".f-tech", root), diff: $(".f-diff", root), sort: $(".f-sort", root),
            clear: $(".f-clear", root), text: $(".results-text", root), spinner: $(".spinner", root),
            grid: $(".results", root), pager: $(".pager", root)
        };
        const state = { search: "", technology: "", difficulty: "", sort: "latest", page: 1 };
        let controller = null;
        let loaded = false;
        let stale = true;
        let lastMeta = null;

        const hasFilters = () => Boolean(state.search || state.technology || state.difficulty || state.sort !== "latest");
        const fetcher = () => (scope === "mine" ? api.getMyProjects : api.getProjects);

        function syncControls() {
            els.search.value = state.search;
            els.diff.value = state.difficulty;
            els.sort.value = state.sort;
            els.clear.hidden = !hasFilters();
        }

        async function loadTechnologies() {
            try {
                els.tech.innerHTML = render.techOptions(await api.getTechnologies({ mine: scope === "mine" }), state.technology);
                els.tech.value = state.technology;
            } catch (error) { /* the filter keeps working with what it has */ }
        }

        async function load() {
            controller?.abort();
            controller = new AbortController();
            const { signal } = controller;
            stale = false;

            const first = !loaded;
            els.grid.setAttribute("aria-busy", "true");
            els.grid.classList.toggle("is-loading", !first);
            els.spinner.hidden = false;
            if (first) {
                els.grid.innerHTML = render.skeletonCards(6);
                els.text.textContent = "Loading projects…";
            }
            els.pager.hidden = true;

            try {
                const { items, meta } = await fetcher()({
                    search: state.search, technology: state.technology, difficulty: state.difficulty,
                    sort: state.sort, page: state.page, limit: PAGE_SIZE
                }, { signal });
                if (signal.aborted) return;

                // The last page can disappear after a delete: go back one page
                if (!items.length && meta.total > 0 && state.page > meta.pages) {
                    state.page = meta.pages;
                    return load();
                }
                loaded = true;
                lastMeta = meta;
                remember(items);
                paint(items, meta);
            } catch (error) {
                if (error.aborted || signal.aborted) return;
                loaded = true;
                els.grid.innerHTML = render.errorState(error.message);
                els.text.textContent = "";
                if (error.status === 401 || error.status === 403) notifyError(error);
            } finally {
                if (!signal.aborted) {
                    els.grid.setAttribute("aria-busy", "false");
                    els.grid.classList.remove("is-loading");
                    els.spinner.hidden = true;
                }
            }
        }

        function paint(items, meta) {
            syncControls();
            if (!items.length) {
                const filtered = Boolean(state.search || state.technology || state.difficulty);
                els.text.textContent = filtered ? "No projects found" : "";
                els.grid.innerHTML = filtered
                    ? render.emptyState({ title: "No projects match your filters", text: "Try a different search, or clear the filters to see everything.", actionLabel: "Clear filters", action: "clear" })
                    : scope === "mine"
                        ? render.emptyState({ title: "You haven't added any projects yet", text: "Share your first project to start building your portfolio.", actionLabel: "Add your first project", action: "add-project" })
                        : render.emptyState({ title: "No projects to explore yet", text: "Be the first to share a project with the community." , actionLabel: "Add a project", action: "add-project" });
                els.pager.hidden = true;
                return;
            }
            const from = (meta.page - 1) * meta.limit + 1;
            els.text.textContent = `Showing ${from}–${from + items.length - 1} of ${meta.total} project${meta.total === 1 ? "" : "s"}`;
            els.grid.innerHTML = items.map(render.projectCard).join("");
            els.pager.innerHTML = render.pagination(meta);
            els.pager.hidden = meta.pages <= 1;
        }

        const reloadFromStart = () => { state.page = 1; load(); };
        const debouncedSearch = debounce(() => { state.search = els.search.value.trim(); reloadFromStart(); });

        els.search.addEventListener("input", () => { els.clear.hidden = !(els.search.value.trim() || state.technology || state.difficulty || state.sort !== "latest"); debouncedSearch(); });
        els.search.addEventListener("keydown", (event) => { if (event.key === "Enter") { debouncedSearch.cancel(); state.search = els.search.value.trim(); reloadFromStart(); } });
        els.tech.addEventListener("change", () => { state.technology = els.tech.value; reloadFromStart(); });
        els.diff.addEventListener("change", () => { state.difficulty = els.diff.value; reloadFromStart(); });
        els.sort.addEventListener("change", () => { state.sort = els.sort.value; reloadFromStart(); });
        els.pager.addEventListener("click", (event) => {
            const button = event.target.closest("[data-page]");
            if (!button || button.disabled) return;
            state.page = Number(button.dataset.page);
            load();
            root.scrollIntoView({ behavior: "smooth", block: "start" });
        });

        return {
            scope,
            root,
            markStale() { stale = true; },
            isStale: () => stale,
            reload() { loadTechnologies(); return load(); },
            ensureLoaded() { if (stale) this.reload(); },
            setSearch(value) { state.search = value.trim(); state.page = 1; syncControls(); },
            clearFilters() {
                Object.assign(state, { search: "", technology: "", difficulty: "", sort: "latest", page: 1 });
                els.tech.value = "";
                syncControls();
                load();
            },
            retry: load,
            getMeta: () => lastMeta
        };
    }

    const lists = {
        "my-projects": createList($('[data-scope="mine"]'), "mine"),
        explore: createList($('[data-scope="explore"]'), "explore")
    };
    const listOf = (element) => Object.values(lists).find((list) => list.root.contains(element));

    // ===== Overview: profile, statistics and latest projects =====
    const overviewGrid = $("#overview-grid");

    async function loadStats() {
        const box = $("#stats");
        box.setAttribute("aria-busy", "true");
        try {
            const stats = await api.getStats();
            for (const node of $$("[data-stat]")) node.textContent = String(stats[node.dataset.stat] ?? 0);
        } catch (error) {
            notifyError(error);
        } finally {
            box.setAttribute("aria-busy", "false");
        }
    }

    async function loadProfile() {
        const cached = session.getUser();
        const paintName = (name) => {
            $("#profile-name").textContent = name;
            $("#welcome-text").textContent = `Welcome back, ${name.split(" ")[0]}.`;
            for (const id of ["topbar-avatar", "profile-avatar"]) $(`#${id}`).textContent = initials(name);
        };
        if (cached?.fullName) paintName(cached.fullName); // instant, before the server answers

        try {
            const profile = await api.getProfile();
            if (!profile) return;
            paintName(profile.name);
            $("#profile-bio").textContent = profile.bio || "Add a short bio so people know what you build.";
            $("#profile-skills").innerHTML = profile.skills.map((skill) => `<li>${esc(skill)}</li>`).join("");
        } catch (error) {
            notifyError(error);
        }
    }

    async function loadLatest() {
        overviewGrid.setAttribute("aria-busy", "true");
        if (!overviewGrid.children.length) overviewGrid.innerHTML = render.skeletonCards(3);
        try {
            const { items } = await api.getMyProjects({ sort: "latest", limit: 3 });
            remember(items);
            overviewGrid.innerHTML = items.length
                ? items.map(render.projectCard).join("")
                : render.emptyState({ title: "No projects yet", text: "Add your first project and it will show up here.", actionLabel: "Add Project", action: "add-project" });
        } catch (error) {
            overviewGrid.innerHTML = render.errorState(error.message);
        } finally {
            overviewGrid.setAttribute("aria-busy", "false");
        }
    }

    // Reload everything that depends on the projects (after create, edit, delete)
    function refreshAll() {
        loadStats();
        loadLatest();
        for (const [name, list] of Object.entries(lists)) {
            list.markStale();
            if (currentView === name) list.reload();
        }
    }

    // ===== Views (hash routing) =====
    let currentView = "overview";

    function showView(name, { focus = true } = {}) {
        if (!VIEWS.includes(name)) name = "overview";
        currentView = name;
        for (const section of $$(".view")) section.hidden = section.dataset.view !== name;
        for (const link of $$(".side-link[data-view]")) {
            const active = link.dataset.view === name;
            link.classList.toggle("active", active);
            if (active) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
        }
        lists[name]?.ensureLoaded();
        closeDrawer();
        if (focus) $(`.view[data-view="${name}"] h1`)?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
    }

    const viewFromHash = () => location.hash.replace("#", "");
    window.addEventListener("hashchange", () => showView(viewFromHash()));

    // ===== Sidebar drawer (mobile) =====
    const sidebar = $("#sidebar");
    const overlay = $("#overlay");
    const toggle = $("#sidebar-toggle");
    function setDrawer(open) {
        sidebar.classList.toggle("open", open);
        overlay.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
    }
    const closeDrawer = () => setDrawer(false);
    toggle.addEventListener("click", () => setDrawer(!sidebar.classList.contains("open")));
    overlay.addEventListener("click", closeDrawer);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeDrawer(); });

    // ===== Global search: jumps to Explore =====
    const globalSearch = $("#global-search");
    globalSearch.addEventListener("keydown", (event) => {
        if (event.key !== "Enter") return;
        lists.explore.setSearch(globalSearch.value);
        lists.explore.markStale();
        if (viewFromHash() === "explore") showView("explore"); else location.hash = "#explore";
        lists.explore.reload();
        globalSearch.value = "";
    });

    $("#notify-btn").addEventListener("click", () => ui.toast.info("You're all caught up", "No new notifications."));
    $("#edit-profile").addEventListener("click", () => ui.toast.info("Coming soon", "Profile editing arrives in the next update."));

    // ===== Project actions =====
    const cardsFor = (id) => $$(`[data-project-id="${CSS.escape(id)}"]`);

    function openCreate() {
        ui.projectForm.open({ onSaved: () => { lists["my-projects"].setSearch(""); refreshAll(); } });
    }

    function openEdit(id) {
        const project = registry.get(id);
        if (!project || !project.isOwner) { ui.toast.error("Not allowed", "You can only edit your own projects."); return; }
        ui.projectForm.open({ project, onSaved: (updated) => { registry.set(updated.id, updated); refreshAll(); } });
    }

    async function removeProject(id, card) {
        const project = registry.get(id);
        const ok = await ui.confirm({
            title: "Delete this project?",
            message: `“${project?.title ?? "This project"}” will be permanently deleted. This can't be undone.`,
            confirmText: "Delete project"
        });
        if (!ok) return;

        cardsFor(id).forEach((node) => node.classList.add("is-busy"));
        try {
            await api.deleteProject(id);
            registry.delete(id);
            ui.toast.success("Project deleted", project ? `“${project.title}” was removed.` : "The project was removed.");
            refreshAll();
        } catch (error) {
            cardsFor(id).forEach((node) => node.classList.remove("is-busy"));
            notifyError(error);
            if (error.status === 404 || error.status === 403) refreshAll();
        }
    }

    async function toggleLike(button) {
        const id = button.dataset.id;
        const liked = button.getAttribute("aria-pressed") !== "true";
        const previous = registry.get(id);
        const paint = (isLiked, count) => cardsFor(id).forEach((node) => {
            const like = $(".like", node);
            like.setAttribute("aria-pressed", String(isLiked));
            $("span", like).textContent = String(count);
        });
        const current = Number($("span", button).textContent) || 0;
        paint(liked, Math.max(current + (liked ? 1 : -1), 0)); // optimistic

        try {
            const result = await api.setLike(id, liked);
            paint(result.likedByMe, result.likes);
            if (previous) registry.set(id, { ...previous, likes: result.likes, likedByMe: result.likedByMe });
            loadStats();
        } catch (error) {
            paint(!liked, current); // put it back
            notifyError(error);
        }
    }

    async function toggleFollow(button) {
        const authorId = button.dataset.author;
        const follow = button.getAttribute("aria-pressed") !== "true";
        const buttons = $$(`[data-action="follow"][data-author="${CSS.escape(authorId)}"]`);
        const paint = (value) => buttons.forEach((node) => {
            node.setAttribute("aria-pressed", String(value));
            node.innerHTML = render.followContent(value);
        });
        buttons.forEach((node) => { node.disabled = true; });
        paint(follow);

        try {
            await api.setFollow(authorId, follow);
            for (const project of registry.values()) if (project.author?.id === authorId) project.authorFollowed = follow;
            ui.toast.success(follow ? "Following" : "Unfollowed", follow ? "You'll see their work in your network." : "You no longer follow this developer.");
            loadStats();
        } catch (error) {
            paint(!follow);
            notifyError(error);
        } finally {
            buttons.forEach((node) => { node.disabled = false; });
        }
    }

    document.addEventListener("click", (event) => {
        const target = event.target.closest("[data-action]");
        if (!target || target.dataset.action === "logout") return;
        const { action } = target.dataset;

        if (action === "add-project") openCreate();
        else if (action === "edit") openEdit(target.dataset.id);
        else if (action === "delete") removeProject(target.dataset.id, target.closest(".project-card"));
        else if (action === "like") toggleLike(target);
        else if (action === "follow") toggleFollow(target);
        else if (action === "clear") listOf(target)?.clearFilters();
        else if (action === "retry") {
            const list = listOf(target);
            if (list) list.retry(); else loadLatest();
        }
    });

    // ===== Start =====
    if (session.isLoggedIn()) {
        showView(viewFromHash(), { focus: false });
        loadProfile();
        loadStats();
        loadLatest();
    }
})();
