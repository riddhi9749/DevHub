// Landing page data: real numbers, featured projects and community members from the DevHub API,
// and a Dashboard button for visitors who are already logged in.
// Nothing here is required for the page to work: if the server is asleep or offline, friendly messages are shown.
(function () {
    const config = window.DEVHUB_CONFIG;
    const projectGrid = document.getElementById("project-grid");
    const peopleGrid = document.getElementById("people-grid");
    if (!config || !projectGrid || !peopleGrid) return;

    const API = config.API_BASE_URL.replace(/\/+$/, "");
    const ORIGIN = new URL(API, window.location.href).origin;
    const TIMEOUT_MS = Math.min(config.REQUEST_TIMEOUT_MS, 20000);

    // ===== Logged-in visitors =====
    function hasSession() {
        try {
            return Boolean(localStorage.getItem("devhub_token") || sessionStorage.getItem("devhub_token"));
        } catch (error) {
            return false;
        }
    }

    if (hasSession()) {
        const login = document.getElementById("nav-login");
        login.textContent = "Dashboard";
        login.href = "dashboard.html";
        for (const id of ["hero-start", "community-join"]) {
            const link = document.getElementById(id);
            if (link) { link.textContent = "Open dashboard"; link.href = "dashboard.html"; }
        }
    }

    // ===== Helpers =====
    async function getJSON(path) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
        try {
            const response = await fetch(`${API}${path}`, { headers: { Accept: "application/json" }, signal: controller.signal });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } finally {
            clearTimeout(timer);
        }
    }

    // Safe element builder: text is always set with textContent, never as HTML
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined) node.textContent = text;
        return node;
    }

    function uploadUrl(value, folder) {
        return typeof value === "string" && new RegExp(`^/uploads/${folder}/[\\w.-]+$`).test(value) ? ORIGIN + value : "";
    }

    const initials = (name) => String(name).trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "?";
    const formatNumber = (value) => new Intl.NumberFormat("en").format(value);

    function note(grid, message) {
        grid.replaceChildren(el("p", "empty-note", message));
        grid.removeAttribute("aria-busy");
    }

    // ===== Rendering =====
    function projectCard(project) {
        const card = el("a", "mini-card");
        card.href = "dashboard.html#explore";

        const image = uploadUrl(project.thumbnail, "projects");
        if (image) {
            const img = el("img", "mini-thumb");
            img.src = image;
            img.alt = "";
            img.loading = "lazy";
            img.decoding = "async";
            card.append(img);
        }

        card.append(el("h3", "", String(project.title || "Untitled")), el("p", "", String(project.description || "")));

        const chips = el("ul", "chips");
        for (const tech of (project.technologies || []).slice(0, 4)) chips.append(el("li", "", String(tech)));
        card.append(chips);

        const meta = el("div", "meta");
        meta.append(el("span", "", `by ${project.author?.fullName || "a DevHub developer"}`), el("span", "", `♥ ${project.likes ?? 0}`));
        card.append(meta);
        return card;
    }

    function personCard(user) {
        const card = el("article", "mini-card");

        const head = el("div", "person-head");
        const avatar = el("span", "person-avatar");
        const picture = uploadUrl(user.profileImage, "avatars");
        if (picture) {
            const img = el("img");
            img.src = picture;
            img.alt = "";
            img.loading = "lazy";
            img.decoding = "async";
            avatar.append(img);
        } else {
            avatar.textContent = initials(user.fullName);
            avatar.setAttribute("aria-hidden", "true");
        }
        const name = el("h3", "", String(user.fullName || "Developer"));
        head.append(avatar, name);
        card.append(head);

        if (user.bio) card.append(el("p", "", String(user.bio)));

        const skills = el("ul", "chips");
        for (const skill of (user.skills || []).slice(0, 4)) skills.append(el("li", "", String(skill)));
        if (skills.children.length) card.append(skills);
        return card;
    }

    function setStat(name, value) {
        const node = document.querySelector(`[data-stat="${name}"]`);
        if (node && Number.isFinite(value)) node.textContent = formatNumber(value);
    }

    // ===== Loading =====
    // While developing, the usual cause is a stopped backend, so say that. Visitors get a calm message.
    const FRIENDLY_ERROR = config.ENV === "development"
        ? `Can't reach the API at ${API}. Is the backend running? Start it with "npm run dev" in devhub-backend, then refresh.`
        : "We couldn't load this right now. The server may be waking up, so please try again in a minute.";

    async function loadProjects() {
        try {
            const body = await getJSON("/projects?sort=liked&limit=6");
            const items = Array.isArray(body.data) ? body.data : [];
            setStat("projects", Number(body.meta?.total));
            if (!items.length) return note(projectGrid, "No projects yet. Sign up and be the first to share one!");
            projectGrid.replaceChildren(...items.map(projectCard));
            projectGrid.removeAttribute("aria-busy");
        } catch (error) {
            console.warn("DevHub: could not load projects:", error);
            note(projectGrid, FRIENDLY_ERROR);
        }
    }

    async function loadPeople() {
        try {
            const body = await getJSON("/users?limit=6");
            const items = Array.isArray(body.data) ? body.data : [];
            setStat("developers", Number(body.meta?.total));
            if (!items.length) return note(peopleGrid, "No developers yet. Be the first to join!");
            peopleGrid.replaceChildren(...items.map(personCard));
            peopleGrid.removeAttribute("aria-busy");
        } catch (error) {
            console.warn("DevHub: could not load developers:", error);
            note(peopleGrid, FRIENDLY_ERROR);
        }
    }

    async function loadTechnologies() {
        try {
            const body = await getJSON("/projects/technologies");
            if (Array.isArray(body.data)) setStat("technologies", body.data.length);
        } catch (error) {
            // the placeholder dash stays
        }
    }

    // Wait until the browser is idle so the page paints first
    const start = () => { loadProjects(); loadPeople(); loadTechnologies(); };
    if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 1500 });
    else setTimeout(start, 200);
})();
