// Dashboard controller: views, lists (search, filters, sort, pagination), stats and project actions.
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, debounce, initials, notifyError } = ui.utils;
    const render = ui.render;

    const PAGE_SIZE = 9;
    const VIEWS = ["overview", "my-projects", "explore", "saved", "ai"];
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
        const fetcher = () => (scope === "mine" ? api.getMyProjects : scope === "saved" ? api.getSavedProjects : api.getProjects);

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
                    : scope === "saved"
                        ? render.emptyState({ title: "No saved projects yet", text: "Tap the bookmark on any project to keep it here for later.", actionLabel: "Explore projects", action: "go-explore" })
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
        explore: createList($('[data-scope="explore"]'), "explore"),
        saved: createList($('[data-scope="saved"]'), "saved")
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
            $("#profile-avatar").textContent = initials(name);
            ui.layout.paintTopbarAvatar({ fullName: name, avatar: session.getUser()?.avatar });
        };
        if (cached?.fullName) paintName(cached.fullName); // instant, before the server answers

        try {
            const profile = await api.getProfile();
            if (!profile) return;
            paintName(profile.name);
            ui.layout.paintTopbarAvatar({ fullName: profile.name, avatar: profile.avatar });
            $("#profile-avatar").replaceChildren(...(profile.avatar ? [Object.assign(new Image(), { src: profile.avatar, alt: "" })] : [document.createTextNode(initials(profile.name))]));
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
        document.dispatchEvent(new CustomEvent("devhub:view", { detail: name }));
        closeDrawer();
        if (focus) $(`.view[data-view="${name}"] h1`)?.focus({ preventScroll: true });
        window.scrollTo({ top: 0 });
    }

    const viewFromHash = () => location.hash.replace("#", "");
    window.addEventListener("hashchange", () => showView(viewFromHash()));

    // ===== Sidebar drawer (mobile) =====
    const drawer = ui.layout.initDrawer();
    const closeDrawer = drawer.close;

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


    // ===== Project actions (like, save, follow, add, edit, delete) =====
    ui.actions.init({
        registry,
        onChange(change) {
            if (change.type === "create") lists["my-projects"].setSearch("");
            if (["create", "edit", "delete"].includes(change.type)) refreshAll();
            else if (change.type === "like" || change.type === "follow") loadStats();
            else if (change.type === "save") {
                lists.saved.markStale();
                if (currentView === "saved") lists.saved.reload();
            }
        }
    });

    document.addEventListener("click", (event) => {
        const target = event.target.closest("[data-action]");
        if (!target) return;
        const { action } = target.dataset;

        if (action === "go-explore") location.hash = "#explore";
        else if (action === "clear") listOf(target)?.clearFilters();
        else if (action === "retry") {
            const list = listOf(target);
            if (list) list.retry(); else loadLatest();
        }
    });

    // ===== Start =====
    if (session.isLoggedIn()) {
        ui.realtime.connect(); // live notifications for the bell
        showView(viewFromHash(), { focus: false });
        loadProfile();
        loadStats();
        loadLatest();
    }
})();
