// The Add / Edit project dialog: validation, thumbnail upload, saving state and server errors.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});
    const { api } = window.DevHub;
    const { notifyError } = ui.utils;

    const dialog = document.getElementById("project-modal");
    const form = document.getElementById("project-form");
    if (!dialog || !form) return;

    const $ = (id) => document.getElementById(id);
    const title = $("modal-title");
    const submit = $("project-submit");
    const spinner = submit.querySelector(".btn-spinner");
    const label = submit.querySelector(".btn-label");
    const mainError = $("form-error");
    const fileInput = $("p-thumbnail");
    const dropzone = $("dropzone");
    const preview = $("image-preview");
    const previewImg = $("preview-img");
    const dropBody = $("dropzone-body");

    const FIELDS = ["title", "description", "technologies", "difficulty", "githubUrl", "liveDemo", "idea"];
    const FIELD_ERRORS = { tech: "technologies", github: "githubUrl", demo: "liveDemo" }; // api field -> input id suffix
    const LIMITS = { title: 60, description: 200 };
    const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
    const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

    let mode = "create";
    let editing = null;
    let onSaved = () => {};
    let saving = false;
    let newFile = null;       // a File chosen in this dialog
    let removeExisting = false; // the user removed the saved image
    let objectUrl = "";

    const field = (name) => form.elements[name];
    const errorBox = (name) => $(`p-${name}-error`);

    function setError(name, message) {
        const input = name === "thumbnail" ? fileInput : field(name);
        const box = errorBox(name);
        if (input) input.setAttribute("aria-invalid", String(Boolean(message)));
        if (box && name !== "technologies") box.textContent = message || "";
        else if (box) box.textContent = message || "Separate with commas.";
    }

    const isHttpUrl = (value) => {
        try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; }
    };
    const toList = (value) => {
        const seen = new Set();
        return value.split(",").map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
    };

    const validators = {
        title: (v) => (v.trim().length < 3 ? "Enter a title of at least 3 characters." : v.length > LIMITS.title ? `Use ${LIMITS.title} characters or fewer.` : ""),
        description: (v) => (v.trim().length < 10 ? "Describe the project in at least 10 characters." : v.length > LIMITS.description ? `Use ${LIMITS.description} characters or fewer.` : ""),
        technologies: (v) => (toList(v).length ? (toList(v).length > 12 ? "Add 12 technologies or fewer." : "") : "Add at least one technology."),
        githubUrl: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://"),
        liveDemo: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://")
    };

    function validateField(name) {
        const message = validators[name] ? validators[name](field(name).value) : "";
        setError(name, message);
        return !message;
    }

    function updateCounter(name) {
        const counter = $(`p-${name}-count`);
        if (counter) counter.textContent = `${field(name).value.length}/${LIMITS[name]}`;
    }

    // ===== Thumbnail =====
    function revokePreview() {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = "";
    }

    function renderImage() {
        const src = newFile ? objectUrl : (!removeExisting && editing?.thumbnail) || "";
        preview.hidden = !src;
        dropBody.hidden = Boolean(src);
        if (src) previewImg.src = src;
        else previewImg.removeAttribute("src");
    }

    function chooseFile(file) {
        if (!file) return;
        if (!IMAGE_TYPES.includes(file.type)) { setError("thumbnail", "Use a JPG, PNG or WebP image."); fileInput.value = ""; return; }
        if (file.size > MAX_IMAGE_BYTES) { setError("thumbnail", "The image must be 2 MB or smaller."); fileInput.value = ""; return; }
        setError("thumbnail", "");
        revokePreview();
        newFile = file;
        objectUrl = URL.createObjectURL(file);
        renderImage();
    }

    function clearImage() {
        revokePreview();
        newFile = null;
        fileInput.value = "";
        removeExisting = Boolean(editing?.thumbnail);
        setError("thumbnail", "");
        renderImage();
    }

    fileInput.addEventListener("change", () => chooseFile(fileInput.files[0]));
    $("change-image").addEventListener("click", () => fileInput.click());
    $("remove-image").addEventListener("click", clearImage);

    for (const type of ["dragenter", "dragover"]) {
        dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.add("is-dragging"); });
    }
    for (const type of ["dragleave", "drop"]) {
        dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.remove("is-dragging"); });
    }
    dropzone.addEventListener("drop", (event) => chooseFile(event.dataTransfer?.files?.[0]));

    // ===== Open / close =====
    function setSaving(value) {
        saving = value;
        submit.disabled = value;
        $("modal-cancel").disabled = value;
        spinner.hidden = !value;
        label.textContent = value ? (mode === "edit" ? "Saving…" : "Adding…") : (mode === "edit" ? "Save changes" : "Add project");
        form.setAttribute("aria-busy", String(value));
    }

    function resetErrors() {
        for (const name of [...FIELDS, "thumbnail"]) setError(name, "");
        mainError.textContent = "";
    }

    // ===== AI description =====
    const generateBtn = $("p-generate");
    let generating = false;
    let generation = 0; // a counter, so an answer that arrives after the dialog was reused is ignored

    function setGenerating(value) {
        generating = value;
        generateBtn.disabled = value;
        generateBtn.querySelector(".btn-spinner").hidden = !value;
        generateBtn.querySelector(".btn-label").textContent = value ? "Writing…" : "Generate description with AI";
        form.setAttribute("aria-busy", String(value || saving));
    }

    generateBtn.addEventListener("click", async () => {
        if (generating || saving) return;
        mainError.textContent = "";

        const idea = field("idea").value.trim();
        const problems = {
            title: validators.title(field("title").value),
            technologies: validators.technologies(field("technologies").value),
            idea: idea.length < 10 ? "Describe your idea in at least 10 characters." : ""
        };
        for (const [name, message] of Object.entries(problems)) setError(name, message);
        if (Object.values(problems).some(Boolean)) {
            form.querySelector('[aria-invalid="true"]')?.focus();
            mainError.textContent = "The AI needs a title, technologies and a short idea.";
            return;
        }

        const token = ++generation;
        setGenerating(true);
        try {
            const text = await api.generateDescription({ title: field("title").value.trim(), tech: toList(field("technologies").value), idea });
            if (token !== generation) return;
            field("description").value = text.slice(0, LIMITS.description);
            updateCounter("description");
            validateField("description");
            field("description").focus();
            ui.toast.success("Description ready", "Check it over and edit anything you like.");
        } catch (error) {
            if (token !== generation) return;
            if (error.fields) {
                for (const [name, message] of Object.entries(error.fields)) {
                    const key = FIELD_ERRORS[name] ?? name;
                    if (FIELDS.includes(key)) setError(key, message);
                }
            }
            mainError.textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
            if (error.status === 401 || error.code === "NETWORK") notifyError(error);
        } finally {
            if (token === generation) setGenerating(false);
        }
    });

    function open({ project = null, onSaved: callback } = {}) {
        mode = project ? "edit" : "create";
        editing = project;
        onSaved = callback || (() => {});
        newFile = null;
        removeExisting = false;
        revokePreview();
        form.reset();
        fileInput.value = "";
        resetErrors();
        generation++; // drop any AI answer still on its way
        setGenerating(false);

        title.textContent = project ? "Edit project" : "Add a project";
        if (project) {
            field("title").value = project.title;
            field("description").value = project.description;
            field("technologies").value = project.tech.join(", ");
            field("difficulty").value = project.difficulty;
            field("githubUrl").value = project.github;
            field("liveDemo").value = project.demo;
        }
        updateCounter("title");
        updateCounter("description");
        renderImage();
        setSaving(false);
        dialog.showModal();
        field("title").focus();
    }

    function close() {
        if (saving) return;
        dialog.close();
    }

    dialog.addEventListener("close", () => { revokePreview(); editing = null; });
    dialog.addEventListener("cancel", (event) => { if (saving) event.preventDefault(); });
    dialog.addEventListener("click", (event) => { if (event.target === dialog) close(); });
    $("modal-close").addEventListener("click", close);
    $("modal-cancel").addEventListener("click", close);

    field("idea").addEventListener("input", () => { if (field("idea").getAttribute("aria-invalid") === "true") setError("idea", ""); });

    for (const name of Object.keys(validators)) {
        field(name).addEventListener("blur", () => validateField(name));
        field(name).addEventListener("input", () => {
            if (field(name).getAttribute("aria-invalid") === "true") validateField(name);
            if (LIMITS[name]) updateCounter(name);
        });
    }

    // ===== Save =====
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (saving) return;
        mainError.textContent = "";

        const results = Object.keys(validators).map(validateField);
        if (results.includes(false)) {
            form.querySelector('[aria-invalid="true"]')?.focus();
            return;
        }

        const input = {
            title: field("title").value.trim(),
            description: field("description").value.trim(),
            tech: toList(field("technologies").value),
            difficulty: field("difficulty").value,
            github: field("githubUrl").value.trim(),
            demo: field("liveDemo").value.trim(),
            thumbnail: newFile,
            removeThumbnail: removeExisting && !newFile
        };

        setSaving(true);
        try {
            const project = mode === "edit" ? await api.updateProject(editing.id, input) : await api.createProject(input);
            const wasEdit = mode === "edit";
            setSaving(false);
            dialog.close();
            ui.toast.success(wasEdit ? "Project updated" : "Project created", `“${project.title}” was ${wasEdit ? "saved" : "added to your projects"}.`);
            onSaved(project, wasEdit ? "edit" : "create");
        } catch (error) {
            setSaving(false);
            if (error.fields) {
                for (const [name, message] of Object.entries(error.fields)) {
                    const key = FIELD_ERRORS[name] ?? name;
                    if (key === "thumbnail" || FIELDS.includes(key)) setError(key, message);
                }
                form.querySelector('[aria-invalid="true"]')?.focus();
            }
            mainError.textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
            if (error.status === 401 || error.status === 403 || error.code === "NETWORK" || error.status === 413) notifyError(error);
        }
    });

    ui.projectForm = { open };
})();
