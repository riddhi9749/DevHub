// Builds the dashboard's HTML. Pure functions: data in, markup out. Every piece of text is escaped.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});
    const { esc, formatDate, initials } = ui.utils;

    const ICONS = {
        heart: '<path d="M12 20s-8-4.800-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6.200-8 11-8 11z"/>',
        edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>',
        trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
        github: '<path d="M9 19c-4 1.500-4-2-6-2m12 4v-3.500a3 3 0 0 0-.8-2.300c2.800-.3 5.800-1.400 5.800-6.200a4.800 4.800 0 0 0-1.300-3.300 4.500 4.500 0 0 0-.1-3.300s-1.100-.3-3.500 1.300a12 12 0 0 0-6.200 0C6.500 2.800 5.400 3.100 5.400 3.100a4.500 4.500 0 0 0-.1 3.300A4.800 4.800 0 0 0 4 9.700c0 4.800 3 5.900 5.800 6.200A3 3 0 0 0 9 18.200V21"/>',
        external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
        userPlus: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6"/>',
        userCheck: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20a6.500 6.500 0 0 1 13 0M16 11l2 2 4-4"/>',
        bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
        linkedin: '<path d="M4 9h4v11H4zM6 4a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 9h4v1.600c.7-1.200 2-1.900 3.600-1.900 3 0 3.400 2 3.400 4.400V20h-4v-5.600c0-1.200 0-2.400-1.500-2.400S14 13.100 14 14.300V20h-4z"/>',
        bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
        send: '<path d="m22 2-7 20-4-9-9-4zM22 2 11 13"/>',
        chat: '<path d="M21 12a8 8 0 0 1-11.500 7.200L4 20l1-4.500A8 8 0 1 1 21 12z"/>',
        back: '<path d="m15 18-6-6 6-6"/>',
        folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 3h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.500-3.500"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.500v.01"/>'
    };
    const svg = (path) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;

    const COVERS = ["#2563eb,#1e3a8a", "#7c3aed,#4c1d95", "#0891b2,#164e63", "#059669,#064e3b", "#d97706,#78350f", "#e11d48,#881337"];
    const coverFor = (text) => {
        let hash = 0;
        for (const char of String(text)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
        return COVERS[hash % COVERS.length];
    };

    // Profile picture if there is a safe link to one, otherwise the person's initials
    function avatar(name, url, size = "") {
        const cls = `user-avatar ${size}`.trim();
        return url
            ? `<span class="${cls}"><img src="${esc(url)}" alt="" referrerpolicy="no-referrer" loading="lazy"></span>`
            : `<span class="${cls}" aria-hidden="true">${esc(initials(name))}</span>`;
    }

    const followContent = (followed) => `${svg(followed ? ICONS.userCheck : ICONS.userPlus)}${followed ? "Following" : "Follow"}`;

    // ===== Project card =====
    function projectCard(p) {
        const id = esc(p.id);
        const media = p.thumbnail
            ? `<div class="card-media"><img src="${esc(p.thumbnail)}" alt="" loading="lazy" decoding="async"></div>`
            : `<div class="card-media cover" style="background:linear-gradient(135deg,${coverFor(p.title)})" aria-hidden="true">${esc(initials(p.title))}</div>`;

        const links = [
            p.github ? `<a class="icon-action" href="${esc(p.github)}" target="_blank" rel="noopener noreferrer" aria-label="GitHub repository for ${esc(p.title)}" title="GitHub">${svg(ICONS.github)}</a>` : "",
            p.demo ? `<a class="icon-action" href="${esc(p.demo)}" target="_blank" rel="noopener noreferrer" aria-label="Live demo of ${esc(p.title)}" title="Live demo">${svg(ICONS.external)}</a>` : ""
        ].join("");

        // Owners get Edit and Delete in the footer; other people's projects get a Follow button next to the author
        const manage = p.isOwner
            ? `<div class="card-manage"><button type="button" class="icon-action" data-action="edit" data-id="${id}" aria-label="Edit ${esc(p.title)}" title="Edit">${svg(ICONS.edit)}</button><button type="button" class="icon-action danger" data-action="delete" data-id="${id}" aria-label="Delete ${esc(p.title)}" title="Delete">${svg(ICONS.trash)}</button></div>`
            : "";

        const follow = p.author && !p.isOwner
            ? `<button type="button" class="follow-btn" data-action="follow" data-author="${esc(p.author.id)}" aria-pressed="${p.authorFollowed}">${followContent(p.authorFollowed)}</button>`
            : "";

        const authorName = p.isOwner ? "You" : p.author?.name || "Unknown developer";
        const owner = p.author
            ? `<div class="card-author"><a class="author-link" href="profile.html?id=${esc(p.author.id)}" aria-label="View ${esc(authorName)}'s profile">${avatar(p.author.name, p.author.avatar, "tiny")}<span>${esc(authorName)}</span></a>${follow}</div>`
            : "";
        const date = formatDate(p.date);

        return `<article class="project-card panel" data-project-id="${id}" data-author="${esc(p.author?.id ?? "")}">
            ${media}
            <div class="card-body">
                ${owner}
                <div class="card-head">
                    <h3>${esc(p.title)}</h3>
                    <span class="badge ${esc(p.difficulty.toLowerCase())}">${esc(p.difficulty)}</span>
                </div>
                <p class="card-desc">${esc(p.description)}</p>
                <ul class="tags" aria-label="Technologies">${p.tech.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
                <div class="card-meta">${date ? `<time datetime="${esc(p.date)}">${esc(date)}</time>` : ""}</div>
                <div class="card-footer">
                    <button type="button" class="like" data-action="like" data-id="${id}" aria-pressed="${p.likedByMe}" aria-label="Like ${esc(p.title)}">${svg(ICONS.heart)}<span>${p.likes}</span></button>
                    <button type="button" class="save-btn" data-action="save" data-id="${id}" aria-pressed="${p.saved}" aria-label="${p.saved ? "Remove" : "Save"} ${esc(p.title)}" title="${p.saved ? "Remove from saved" : "Save"}">${svg(ICONS.bookmark)}</button>
                    <div class="card-links">${links}</div>
                    ${manage}
                </div>
            </div>
        </article>`;
    }

    const skeletonCards = (count = 6) => Array.from({ length: count }, () => `<article class="project-card panel skeleton" aria-hidden="true">
        <div class="card-media cover"></div>
        <div class="card-body"><span class="line w60"></span><span class="line"></span><span class="line w80"></span><span class="line w60"></span></div>
    </article>`).join("");

    function emptyState({ title, text, actionLabel, action }) {
        return `<div class="state-box empty" role="status">
            <span class="state-icon">${svg(ICONS.folder)}</span>
            <h3>${esc(title)}</h3>
            <p class="muted">${esc(text)}</p>
            ${actionLabel ? `<button type="button" class="primary-btn" data-action="${esc(action)}">${esc(actionLabel)}</button>` : ""}
        </div>`;
    }

    function errorState(message) {
        return `<div class="state-box error" role="alert">
            <span class="state-icon danger">${svg(ICONS.alert)}</span>
            <h3>We couldn't load projects</h3>
            <p class="muted">${esc(message)}</p>
            <button type="button" class="secondary-btn" data-action="retry">Try again</button>
        </div>`;
    }

    // ===== Search, filters and sort (shared by My Projects and Explore) =====
    function listShell(scope) {
        const label = scope === "mine" ? "your projects" : scope === "saved" ? "saved projects" : "all projects";
        return `<div class="toolbar" role="search" aria-label="Filter ${label}">
            <label class="tool-search">${svg(ICONS.search)}
                <input class="f-search" type="search" placeholder="Search title, description or technology" aria-label="Search ${label}" autocomplete="off" maxlength="100">
            </label>
            <select class="f-tech" aria-label="Filter by technology"><option value="">All technologies</option></select>
            <select class="f-diff" aria-label="Filter by difficulty">
                <option value="">All difficulties</option><option>Beginner</option><option>Intermediate</option><option>Advanced</option>
            </select>
            <select class="f-sort" aria-label="Sort projects">
                <option value="latest">Latest</option><option value="oldest">Oldest</option><option value="liked">Most liked</option>
            </select>
            <button type="button" class="ghost-btn f-clear" data-action="clear" hidden>Clear filters</button>
        </div>
        <p class="results-meta" aria-live="polite"><span class="results-text"></span><span class="spinner" hidden role="presentation"></span></p>
        <div class="project-grid results" aria-busy="false"></div>
        <nav class="pager" aria-label="Pagination" hidden></nav>`;
    }

    function techOptions(list, selected) {
        const values = selected && !list.some((t) => t.toLowerCase() === selected.toLowerCase()) ? [selected, ...list] : list;
        return `<option value="">All technologies</option>${values.map((t) => `<option value="${esc(t)}"${t.toLowerCase() === selected.toLowerCase() ? " selected" : ""}>${esc(t)}</option>`).join("")}`;
    }

    function pageNumbers(page, pages) {
        const set = new Set([1, pages, page - 1, page, page + 1]);
        const list = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
        const out = [];
        list.forEach((n, i) => {
            if (i && n - list[i - 1] > 1) out.push("gap");
            out.push(n);
        });
        return out;
    }

    function pagination(meta) {
        if (meta.pages <= 1) return "";
        const buttons = pageNumbers(meta.page, meta.pages).map((n) => (n === "gap"
            ? '<span class="page-gap" aria-hidden="true">…</span>'
            : `<button type="button" class="page-btn" data-page="${n}" aria-label="Page ${n}"${n === meta.page ? ' aria-current="page"' : ""}>${n}</button>`)).join("");
        return `<button type="button" class="page-btn" data-page="${meta.page - 1}" aria-label="Previous page"${meta.hasPrev ? "" : " disabled"}>Previous</button>${buttons}<button type="button" class="page-btn" data-page="${meta.page + 1}" aria-label="Next page"${meta.hasNext ? "" : " disabled"}>Next</button>`;
    }

    ui.render = { ICONS, svg, avatar, followContent, projectCard, skeletonCards, emptyState, errorState, listShell, techOptions, pagination };
})();
