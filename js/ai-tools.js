// Dashboard "AI Tools" view: README generator (copy / download) and tech stack advisor.
(function () {
    const { api } = window.DevHub;
    const ui = window.DevHubUI;
    const { esc, notifyError } = ui.utils;

    const readmeForm = document.getElementById("readme-form");
    const stackForm = document.getElementById("stack-form");
    if (!readmeForm || !stackForm) return;

    const $ = (id) => document.getElementById(id);
    const isHttpUrl = (value) => { try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; } };
    const toList = (value) => {
        const seen = new Set();
        return value.split(",").map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    };
    const toLines = (value) => value.split("\n").map((line) => line.trim()).filter(Boolean);

    function setBusy(button, busy, idle, working) {
        button.disabled = busy;
        button.querySelector(".btn-spinner").hidden = !busy;
        button.querySelector(".btn-label").textContent = busy ? working : idle;
    }

    // prefix: "ai-r" or "ai-t"; shows one message under each field
    function showErrors(prefix, errors) {
        for (const input of document.querySelectorAll(`[id^="${prefix}-"]:not([id$="-error"])`)) {
            const name = input.id.slice(prefix.length + 1);
            const message = errors[name] || "";
            input.setAttribute("aria-invalid", String(Boolean(message)));
            const box = $(`${prefix}-${name}-error`);
            if (box && !(name === "tech" && prefix === "ai-r" && !message)) box.textContent = message;
        }
        return Object.values(errors).some(Boolean);
    }

    // ===== Your projects as a starting point =====
    const source = $("ai-source");
    let projects = [];
    let loaded = false;

    async function loadProjects() {
        if (loaded) return;
        loaded = true;
        try {
            const { items } = await api.getMyProjects({ sort: "latest", limit: 50 });
            projects = items;
            source.insertAdjacentHTML("beforeend", items.map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join(""));
        } catch (error) {
            loaded = false; // try again next time the view opens
        }
    }

    document.addEventListener("devhub:view", (event) => { if (event.detail === "ai") loadProjects(); });
    if (location.hash === "#ai") loadProjects();

    source.addEventListener("change", () => {
        const project = projects.find((p) => p.id === source.value);
        if (!project) return;
        $("ai-r-title").value = project.title;
        $("ai-r-description").value = project.description;
        $("ai-r-tech").value = project.tech.join(", ");
        $("ai-r-github").value = project.github;
        $("ai-r-demo").value = project.demo;
        showErrors("ai-r", {});
    });

    // ===== README =====
    const readmeText = $("readme-text");
    const readmeOutput = $("readme-output");
    const readmeSubmit = $("readme-submit");
    let readmeBusy = false;

    readmeForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (readmeBusy) return;
        $("readme-error").textContent = "";

        const title = $("ai-r-title").value.trim();
        const description = $("ai-r-description").value.trim();
        const tech = toList($("ai-r-tech").value);
        const features = toLines($("ai-r-features").value);
        const github = $("ai-r-github").value.trim();
        const demo = $("ai-r-demo").value.trim();

        const errors = {
            title: title.length < 3 ? "Enter a project name of at least 3 characters." : "",
            description: description.length < 10 ? "Describe the project in at least 10 characters." : "",
            tech: tech.length ? (tech.length > 12 ? "Add 12 technologies or fewer." : "") : "Add at least one technology.",
            features: features.length > 10 ? "Add 10 features or fewer." : "",
            github: !github || isHttpUrl(github) ? "" : "Enter a full link starting with https://",
            demo: !demo || isHttpUrl(demo) ? "" : "Enter a full link starting with https://"
        };
        if (showErrors("ai-r", errors)) {
            readmeForm.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        readmeBusy = true;
        setBusy(readmeSubmit, true, "Generate README", "Writing…");
        try {
            readmeText.value = await api.generateReadme({ title, description, tech, features, github, demo });
            readmeOutput.hidden = false;
            readmeOutput.dataset.title = title;
            readmeOutput.scrollIntoView({ behavior: "smooth", block: "nearest" });
            ui.toast.success("README ready", "Copy it or download it as a .md file.");
        } catch (error) {
            if (error.fields) showErrors("ai-r", error.fields);
            $("readme-error").textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
            if (error.status === 401 || error.code === "NETWORK") notifyError(error);
        } finally {
            readmeBusy = false;
            setBusy(readmeSubmit, false, "Generate README", "Writing…");
        }
    });

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (e) {
            readmeText.select(); // older browsers, or no permission
            try { return document.execCommand("copy"); } catch (error) { return false; }
        }
    }

    $("readme-copy").addEventListener("click", async () => {
        if (!readmeText.value) return;
        if (await copyText(readmeText.value)) ui.toast.success("Copied", "The README is on your clipboard.");
        else ui.toast.error("Couldn't copy", "Select the text and copy it with Ctrl+C.");
    });

    $("readme-download").addEventListener("click", () => {
        if (!readmeText.value) return;
        const slug = (readmeOutput.dataset.title || "project").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "project";
        const url = URL.createObjectURL(new Blob([readmeText.value], { type: "text/markdown;charset=utf-8" }));
        const link = Object.assign(document.createElement("a"), { href: url, download: `${slug}-README.md` });
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    // ===== Tech stack =====
    const STACK_LABELS = [
        ["frontend", "Frontend"], ["backend", "Backend"], ["database", "Database"],
        ["authentication", "Authentication"], ["deployment", "Deployment"], ["libraries", "Optional libraries"]
    ];
    const stackSubmit = $("stack-submit");
    const stackResult = $("stack-result");
    let stackBusy = false;

    function renderStack(stack) {
        stackResult.innerHTML = STACK_LABELS
            .filter(([key]) => Array.isArray(stack[key]) && stack[key].length)
            .map(([key, label]) => `
                <article class="stack-group">
                    <h3>${esc(label)}</h3>
                    <ul>${stack[key].map((item) => `<li><strong>${esc(item.name)}</strong>${item.reason ? `<span class="muted">${esc(item.reason)}</span>` : ""}</li>`).join("")}</ul>
                </article>`)
            .join("");
    }

    stackForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (stackBusy) return;
        $("stack-error").textContent = "";

        const idea = $("ai-t-idea").value.trim();
        const tech = toList($("ai-t-tech").value);
        const errors = {
            idea: idea.length < 10 ? "Describe your idea in at least 10 characters." : "",
            tech: tech.length > 12 ? "Add 12 technologies or fewer." : ""
        };
        if (showErrors("ai-t", errors)) {
            stackForm.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        stackBusy = true;
        setBusy(stackSubmit, true, "Suggest a stack", "Thinking…");
        stackResult.setAttribute("aria-busy", "true");
        try {
            renderStack(await api.suggestTechStack({ idea, tech }));
        } catch (error) {
            if (error.fields) showErrors("ai-t", error.fields);
            $("stack-error").textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
            if (error.status === 401 || error.code === "NETWORK") notifyError(error);
        } finally {
            stackBusy = false;
            stackResult.removeAttribute("aria-busy");
            setBusy(stackSubmit, false, "Suggest a stack", "Thinking…");
        }
    });
})();
