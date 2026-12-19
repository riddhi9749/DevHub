// Dashboard UI. All data comes from js/api.js. This file never uses fetch or localStorage.
const { api } = window.DevHub;

const $ = (id) => document.getElementById(id);
const grid = $("project-grid");
const toastEl = $("toast");

// ===== State =====
let projects = [];
let status = "loading"; // "loading" | "ready" | "error"
let loadError = "";
let newestId = null;
let toastTimer;
const pendingLikes = new Set();

// ===== Helpers =====
const svg = (path) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
const ICONS = {
    heart: svg('<path d="M12 20s-8-4.800-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6.200-8 11-8 11z"/>'),
    code: svg('<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>'),
    link: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>')
};

const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const initials = (title) => title.split(/\s+/).map((word) => word[0]).join("").slice(0, 2).toUpperCase();
// The server does not send a cover color, so derive a steady one from the title
const hueFor = (title) => [...title].reduce((hue, char) => (hue * 31 + char.charCodeAt(0)) % 360, 0);

function toast(message) {
    toastEl.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastEl.textContent = ""), 3200);
}

// ===== Rendering =====
function skeletonHTML() {
    const card = '<div class="project-card panel skeleton" aria-hidden="true"><div class="cover"></div><div class="card-body"><span class="line w60"></span><span class="line"></span><span class="line w80"></span></div></div>';
    return card.repeat(6);
}

function cardHTML(project, index) {
    const hue = hueFor(project.title);
    return `
    <article class="project-card panel${project.id === newestId ? " is-new" : ""}" style="animation-delay:${index * 50}ms">
        <div class="cover" aria-hidden="true" style="background:linear-gradient(135deg,hsl(${hue} 80% 55%),hsl(${hue + 40} 70% 32%))">${esc(initials(project.title))}</div>
        <div class="card-body">
            <div class="card-head">
                <h3>${esc(project.title)}</h3>
                <span class="badge ${project.difficulty.toLowerCase()}">${esc(project.difficulty)}</span>
            </div>
            <p>${esc(project.description)}</p>
            <ul class="tags" aria-label="Technologies">${project.tech.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
            <div class="card-actions">
                ${project.github ? `<a class="secondary-btn" href="${esc(project.github)}" target="_blank" rel="noopener noreferrer">${ICONS.code} GitHub</a>` : ""}
                ${project.demo ? `<a class="secondary-btn" href="${esc(project.demo)}" target="_blank" rel="noopener noreferrer">${ICONS.link} Demo</a>` : ""}
                <button type="button" class="like" data-id="${esc(project.id)}" aria-pressed="${project.likedByMe}" aria-label="Like ${esc(project.title)}">${ICONS.heart}<span>${project.likes}</span></button>
            </div>
        </div>
    </article>`;
}

const controls = { search: $("filter-search"), tech: $("filter-tech"), level: $("filter-level"), sort: $("filter-sort") };

function fillTechOptions() {
    const selected = controls.tech.value;
    controls.tech.length = 1;
    [...new Set(projects.flatMap((p) => p.tech))]
        .sort((a, b) => a.localeCompare(b))
        .forEach((tech) => controls.tech.add(new Option(tech, tech)));
    controls.tech.value = selected;
}

function render() {
    grid.setAttribute("aria-busy", String(status === "loading"));
    $("add-project-btn").disabled = status !== "ready";

    if (status === "loading") {
        grid.innerHTML = skeletonHTML();
        $("result-count").textContent = "Loading projects…";
        return;
    }
    if (status === "error") {
        grid.innerHTML = `<div class="state-box panel" role="alert"><strong>Couldn't load projects</strong><p class="muted">${esc(loadError)}</p><button type="button" class="secondary-btn" data-action="retry">Try again</button></div>`;
        $("result-count").textContent = "";
        return;
    }

    const query = controls.search.value.trim().toLowerCase();
    const list = projects
        .filter((p) => !query || `${p.title} ${p.description} ${p.tech.join(" ")}`.toLowerCase().includes(query))
        .filter((p) => !controls.tech.value || p.tech.includes(controls.tech.value))
        .filter((p) => !controls.level.value || p.difficulty === controls.level.value)
        .sort((a, b) => ({
            latest: b.date.localeCompare(a.date),
            oldest: a.date.localeCompare(b.date),
            liked: b.likes - a.likes
        }[controls.sort.value]));

    const empty = projects.length ? "No projects match your filters." : "No projects yet. Add your first one.";
    grid.innerHTML = list.length ? list.map(cardHTML).join("") : `<p class="empty muted">${empty}</p>`;
    $("result-count").textContent = `${list.length} of ${projects.length} projects`;
}

// ===== Loading data =====
async function loadProjects() {
    status = "loading";
    render();
    try {
        projects = await api.getProjects();
        status = "ready";
        fillTechOptions();
    } catch (error) {
        status = "error";
        loadError = error.message;
    }
    render();
}

// ===== Filters =====
Object.values(controls).forEach((control) => control.addEventListener("input", render));
$("global-search").addEventListener("input", (event) => {
    controls.search.value = event.target.value;
    render();
});

// ===== Grid clicks: retry and like =====
grid.addEventListener("click", (event) => {
    if (event.target.closest('[data-action="retry"]')) return loadProjects();
    const button = event.target.closest(".like");
    if (button) toggleLike(button.dataset.id);
});

const focusLike = (id) => grid.querySelector(`.like[data-id="${CSS.escape(String(id))}"]`)?.focus();

// Optimistic: update the screen at once, undo it if the server says no
async function toggleLike(id) {
    const project = projects.find((p) => String(p.id) === id);
    if (!project || pendingLikes.has(project.id)) return;

    const before = { likes: project.likes, likedByMe: project.likedByMe };
    const liked = !project.likedByMe;
    pendingLikes.add(project.id);
    project.likedByMe = liked;
    project.likes += liked ? 1 : -1;
    render();
    focusLike(project.id);

    try {
        Object.assign(project, await api.setLike(project.id, liked));
    } catch (error) {
        Object.assign(project, before);
        toast(error.message);
    } finally {
        pendingLikes.delete(project.id);
        render();
        focusLike(project.id);
    }
}

// ===== Add project =====
const modal = $("project-modal");
const form = $("project-form");
const submitButton = $("project-submit");
const TECH_HINT = "Separate with commas.";

// Splits "React, node.js" into a list, ignoring blanks and repeats such as "react" and "React"
const parseTech = (value) => {
    const seen = new Set();
    return value.split(",").map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
};
const isWebUrl = (value) => {
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; }
};

const rules = {
    title: (v) => (v.trim().length >= 3 ? "" : "Enter a title of at least 3 characters."),
    description: (v) => (v.trim().length >= 10 ? "" : "Describe your project in at least 10 characters."),
    tech: (v) => (parseTech(v).length ? "" : "Add at least one technology, separated by commas."),
    github: (v) => (!v.trim() || isWebUrl(v.trim()) ? "" : "Enter a full link starting with https://"),
    demo: (v) => (!v.trim() || isWebUrl(v.trim()) ? "" : "Enter a full link starting with https://")
};

function showFieldError(field, message) {
    field.setAttribute("aria-invalid", String(Boolean(message)));
    $(`${field.id}-error`).textContent = message || (field.name === "tech" ? TECH_HINT : "");
}

const validateField = (field) => {
    const message = rules[field.name](field.value);
    showFieldError(field, message);
    return !message;
};

function openModal() {
    form.reset();
    form.querySelectorAll("[aria-invalid]").forEach((field) => field.removeAttribute("aria-invalid"));
    form.querySelectorAll(".form-error").forEach((el) => (el.textContent = ""));
    $("p-tech-error").textContent = TECH_HINT;
    modal.showModal();
    $("p-title").focus();
}

function closeModal() {
    modal.close();
    $("add-project-btn").focus();
}

$("add-project-btn").addEventListener("click", openModal);
$("modal-close").addEventListener("click", closeModal);
$("modal-cancel").addEventListener("click", closeModal);
modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });

form.addEventListener("focusout", (event) => {
    if (event.target.name in rules && event.target.value) validateField(event.target);
});
form.addEventListener("input", (event) => {
    $("form-error").textContent = "";
    if (event.target.getAttribute("aria-invalid") === "true") validateField(event.target);
});

function setSaving(saving) {
    submitButton.disabled = saving;
    submitButton.textContent = saving ? "Adding…" : "Add project";
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const invalid = Object.keys(rules).map((name) => form.elements[name]).filter((field) => !validateField(field));
    if (invalid.length) return invalid[0].focus();

    // Only what the user typed. The server decides id, date and likes.
    const input = {
        title: form.elements.title.value.trim(),
        description: form.elements.description.value.trim(),
        tech: parseTech(form.elements.tech.value),
        difficulty: form.elements.difficulty.value,
        github: form.elements.github.value.trim(),
        demo: form.elements.demo.value.trim()
    };

    setSaving(true);
    try {
        const project = await api.createProject(input);
        projects.unshift(project);
        newestId = project.id;
        fillTechOptions();

        // Clear filters so the new project is visible straight away
        controls.search.value = "";
        $("global-search").value = "";
        controls.tech.value = "";
        controls.level.value = "";
        controls.sort.value = "latest";

        modal.close();
        render();
        grid.querySelector(".is-new")?.scrollIntoView({ behavior: "smooth", block: "center" });
        toast(`"${project.title}" was added.`);
    } catch (error) {
        // Validation errors from the server go under the matching fields
        const fields = Object.entries(error.fields || {}).filter(([name]) => form.elements[name]);
        fields.forEach(([name, message]) => showFieldError(form.elements[name], String(message)));
        if (fields.length) form.elements[fields[0][0]].focus();
        else $("form-error").textContent = error.message;
    } finally {
        setSaving(false);
    }
});

// ===== Sidebar drawer (mobile) =====
const sidebar = $("sidebar");
const overlay = $("overlay");
const sidebarToggle = $("sidebar-toggle");

function setSidebar(open) {
    sidebar.classList.toggle("open", open);
    overlay.classList.toggle("open", open);
    sidebarToggle.setAttribute("aria-expanded", String(open));
}

sidebarToggle.addEventListener("click", () => setSidebar(!sidebar.classList.contains("open")));
overlay.addEventListener("click", () => setSidebar(false));
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && sidebar.classList.contains("open")) {
        setSidebar(false);
        sidebarToggle.focus();
    }
});

// ===== Placeholder actions =====
$("notify-btn").addEventListener("click", () => toast("No new notifications."));
$("edit-profile").addEventListener("click", () => toast("Profile editing is coming soon."));
sidebar.addEventListener("click", (event) => {
    const link = event.target.closest('.side-link[href="#"]');
    if (link) {
        event.preventDefault();
        toast(`${link.title} is coming soon.`);
    }
    setSidebar(false);
});

// ===== Profile (placeholder text in the HTML stays if the request fails) =====
async function loadProfile() {
    try {
        const profile = await api.getProfile();
        if (!profile) return;
        const letters = initials(profile.name);
        $("profile-name").textContent = profile.name;
        $("profile-bio").textContent = profile.bio;
        $("profile-skills").innerHTML = profile.skills.map((skill) => `<li>${esc(skill)}</li>`).join("");
        $("stat-followers").textContent = profile.followers;
        $("stat-following").textContent = profile.following;
        $("profile-avatar").textContent = letters;
        $("topbar-avatar").textContent = letters;
        $("topbar-avatar").setAttribute("aria-label", profile.name);
    } catch (error) {
        // Keep the placeholder profile; the projects area shows its own error state
    }
}

loadProfile();
loadProjects();
