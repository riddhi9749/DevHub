// Actions on project cards, shared by the dashboard and the profile page:
// like, save, follow, add, edit and delete. Both pages call ui.actions.init() once.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});
    const { api } = window.DevHub;
    const { notifyError } = ui.utils;
    const render = ui.render;

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
    const cardsFor = (id) => $$(`[data-project-id="${CSS.escape(id)}"]`);

    // registry: Map of every loaded project (id -> project). onChange({ type, ... }) tells the page what happened.
    function init({ registry, onChange = () => {} }) {
        function openCreate() {
            ui.projectForm.open({ onSaved: (project) => onChange({ type: "create", project }) });
        }

        function openEdit(id) {
            const project = registry.get(id);
            if (!project || !project.isOwner) { ui.toast.error("Not allowed", "You can only edit your own projects."); return; }
            ui.projectForm.open({ project, onSaved: (updated) => { registry.set(updated.id, updated); onChange({ type: "edit", project: updated }); } });
        }

        async function removeProject(id) {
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
                onChange({ type: "delete", id });
            } catch (error) {
                cardsFor(id).forEach((node) => node.classList.remove("is-busy"));
                notifyError(error);
                if (error.status === 404 || error.status === 403) onChange({ type: "delete", id });
            }
        }

        async function toggleLike(button) {
            const id = button.dataset.id;
            const liked = button.getAttribute("aria-pressed") !== "true";
            const current = Number($("span", button).textContent) || 0;
            const paint = (isLiked, count) => cardsFor(id).forEach((node) => {
                const like = $(".like", node);
                like.setAttribute("aria-pressed", String(isLiked));
                $("span", like).textContent = String(count);
            });
            paint(liked, Math.max(current + (liked ? 1 : -1), 0)); // instant, then confirmed by the server

            try {
                const result = await api.setLike(id, liked);
                paint(result.likedByMe, result.likes);
                const project = registry.get(id);
                if (project) registry.set(id, { ...project, likes: result.likes, likedByMe: result.likedByMe });
                onChange({ type: "like", id });
            } catch (error) {
                paint(!liked, current);
                notifyError(error);
            }
        }

        async function toggleSave(button) {
            const id = button.dataset.id;
            const saved = button.getAttribute("aria-pressed") !== "true";
            const title = registry.get(id)?.title ?? "project";
            const paint = (value) => cardsFor(id).forEach((node) => {
                const save = $(".save-btn", node);
                save.setAttribute("aria-pressed", String(value));
                save.setAttribute("aria-label", `${value ? "Remove" : "Save"} ${title}`);
                save.title = value ? "Remove from saved" : "Save";
            });
            paint(saved);

            try {
                const result = await api.setSaved(id, saved);
                paint(result.saved);
                const project = registry.get(id);
                if (project) registry.set(id, { ...project, saved: result.saved });
                ui.toast.success(result.saved ? "Saved" : "Removed from saved", result.saved ? "Find it under Saved in the sidebar." : "");
                onChange({ type: "save", id, saved: result.saved });
            } catch (error) {
                paint(!saved);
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
                const result = await api.setFollow(authorId, follow);
                for (const project of registry.values()) if (project.author?.id === authorId) project.authorFollowed = follow;
                ui.toast.success(follow ? "Following" : "Unfollowed", follow ? "You're now following this developer." : "You no longer follow this developer.");
                onChange({ type: "follow", authorId, following: follow, followersCount: result.followersCount });
            } catch (error) {
                paint(!follow);
                notifyError(error);
            } finally {
                buttons.forEach((node) => { node.disabled = false; });
            }
        }

        document.addEventListener("click", (event) => {
            const target = event.target.closest("[data-action]");
            if (!target) return;
            switch (target.dataset.action) {
                case "add-project": openCreate(); break;
                case "edit": openEdit(target.dataset.id); break;
                case "delete": removeProject(target.dataset.id); break;
                case "like": toggleLike(target); break;
                case "save": toggleSave(target); break;
                case "follow": toggleFollow(target); break;
                default: break;
            }
        });
    }

    ui.actions = { init };
})();
