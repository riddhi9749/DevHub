// Settings page: profile, profile picture, theme, password and account deletion.
(function () {
    const { api, session } = window.DevHub;
    const ui = window.DevHubUI;
    const { initials, notifyError } = ui.utils;

    if (!session.isLoggedIn()) return; // session-guard.js is already redirecting to the login page

    const $ = (id) => document.getElementById(id);
    const stateBox = $("settings-state");
    const content = $("settings-content");

    ui.layout.initDrawer();
    ui.realtime.connect(); // live notifications for the bell

    // ===== Shared helpers =====
    const isHttpUrl = (value) => { try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; } };
    const toList = (value) => {
        const seen = new Set();
        return value.split(",").map((item) => item.trim()).filter((item) => item && !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()));
    };

    function setBusy(button, busy, idle, working) {
        button.disabled = busy;
        button.querySelector(".btn-spinner").hidden = !busy;
        button.querySelector(".btn-label").textContent = busy ? working : idle;
    }

    function setError(id, message, fallback = "") {
        const input = $(`s-${id}`);
        const box = $(`s-${id}-error`);
        if (input) input.setAttribute("aria-invalid", String(Boolean(message)));
        if (box) box.textContent = message || fallback;
    }

    // Wires one form: validators run on blur and on submit, server errors land under the right field
    function createForm({ form, fields, validators, mainError, hints = {} }) {
        const check = (name) => {
            const message = validators[name]($(`s-${name}`).value);
            setError(name, message, hints[name]);
            return !message;
        };
        for (const name of fields) {
            $(`s-${name}`).addEventListener("blur", () => check(name));
            $(`s-${name}`).addEventListener("input", () => { if ($(`s-${name}`).getAttribute("aria-invalid") === "true") check(name); });
        }
        return {
            validate() {
                mainError.textContent = "";
                const ok = !fields.map(check).includes(false);
                if (!ok) form.querySelector('[aria-invalid="true"]')?.focus();
                return ok;
            },
            showServerError(error) {
                if (error.fields) {
                    for (const [name, message] of Object.entries(error.fields)) if (fields.includes(name)) setError(name, message);
                    form.querySelector('[aria-invalid="true"]')?.focus();
                }
                mainError.textContent = error.fields ? "Fix the highlighted fields and try again." : error.message;
                if (error.status === 403 || error.code === "NETWORK") notifyError(error);
            }
        };
    }

    // ===== Loading =====
    let profile = null;

    function showState(html) { stateBox.innerHTML = html; content.hidden = true; }

    async function load() {
        showState('<div class="state-box" role="status"><span class="spinner big" aria-hidden="true"></span><p class="muted">Loading your settings…</p></div>');
        try {
            profile = await api.getProfile();
            if (!profile) throw new Error("bad profile");
            stateBox.innerHTML = "";
            content.hidden = false;
            fillProfile();
            paintPicture();
            syncThemeRadios();
            if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
        } catch (error) {
            if (error.aborted) return;
            showState(`<div class="state-box" role="alert"><h3>We couldn't load your settings</h3><p class="muted">${ui.utils.esc(error.message || "Something went wrong.")}</p><button type="button" class="primary-btn" id="settings-retry">Try again</button></div>`);
            $("settings-retry").addEventListener("click", load);
        }
    }

    // ===== Profile =====
    const profileForm = $("profile-form");
    const profileSubmit = $("profile-submit");
    const profileFields = ["fullName", "bio", "skills", "github", "linkedin"];
    const profileHelper = createForm({
        form: profileForm,
        fields: profileFields,
        mainError: $("profile-form-error"),
        hints: { skills: "Separate with commas." },
        validators: {
            fullName: (v) => (v.trim().length < 2 ? "Enter your full name." : v.trim().length > 80 ? "Use 80 characters or fewer." : ""),
            bio: (v) => (v.length > 300 ? "Use 300 characters or fewer." : ""),
            skills: (v) => { const list = toList(v); return list.length > 20 ? "Add 20 skills or fewer." : list.some((s) => s.length > 30) ? "Each skill must be 30 characters or fewer." : ""; },
            github: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://"),
            linkedin: (v) => (!v.trim() || isHttpUrl(v.trim()) ? "" : "Enter a full link starting with https://")
        }
    });

    function fillProfile() {
        $("s-fullName").value = profile.name;
        $("s-bio").value = profile.bio;
        $("s-skills").value = profile.skills.join(", ");
        $("s-github").value = profile.github;
        $("s-linkedin").value = profile.linkedin;
        $("s-bio-count").textContent = `${profile.bio.length}/300`;
    }

    $("s-bio").addEventListener("input", () => { $("s-bio-count").textContent = `${$("s-bio").value.length}/300`; });

    let savingProfile = false;
    profileForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (savingProfile || !profileHelper.validate()) return;
        savingProfile = true;
        setBusy(profileSubmit, true, "Save changes", "Saving…");
        try {
            const updated = await api.updateProfile({
                fullName: $("s-fullName").value.trim(),
                bio: $("s-bio").value.trim(),
                skills: toList($("s-skills").value),
                github: $("s-github").value.trim(),
                linkedin: $("s-linkedin").value.trim()
            });
            profile = { ...profile, ...updated, theme: profile.theme };
            fillProfile();
            paintPicture();
            ui.layout.paintTopbarAvatar();
            ui.toast.success("Profile updated", "Your changes were saved.");
        } catch (error) {
            profileHelper.showServerError(error);
        } finally {
            savingProfile = false;
            setBusy(profileSubmit, false, "Save changes", "Saving…");
        }
    });

    // ===== Profile picture =====
    const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
    const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
    const avatarInput = $("s-avatar");
    const avatarSave = $("avatar-save");
    const avatarCancel = $("avatar-cancel");
    const avatarRemove = $("avatar-remove");
    const avatarError = $("s-avatar-error");
    let pendingFile = null;
    let pendingUrl = "";
    let avatarBusy = false;

    function paintPicture() {
        const holder = $("picture-preview");
        const shown = pendingUrl || profile.avatar;
        holder.replaceChildren();
        const wrap = document.createElement("span");
        wrap.className = "user-avatar";
        if (shown) {
            const img = document.createElement("img");
            img.alt = pendingUrl ? "Preview of your new picture" : "Your profile picture";
            img.referrerPolicy = "no-referrer";
            img.src = shown;
            wrap.append(img);
        } else {
            wrap.textContent = initials(profile.name);
            wrap.setAttribute("aria-hidden", "true");
        }
        holder.append(wrap);

        const hasPending = Boolean(pendingFile);
        avatarSave.hidden = !hasPending;
        avatarCancel.hidden = !hasPending;
        avatarRemove.hidden = hasPending || !profile.avatar;
        $("avatar-choose").textContent = profile.avatar ? "Choose new picture" : "Choose picture";
    }

    function discardPending() {
        if (pendingUrl) URL.revokeObjectURL(pendingUrl);
        pendingFile = null;
        pendingUrl = "";
        avatarInput.value = "";
    }

    avatarInput.addEventListener("change", () => {
        const file = avatarInput.files[0];
        if (!file) return;
        avatarError.textContent = "";
        if (!IMAGE_TYPES.includes(file.type)) { avatarError.textContent = "Use a JPG, PNG or WebP image."; avatarInput.value = ""; return; }
        if (file.size > MAX_IMAGE_BYTES) { avatarError.textContent = "The image must be 2 MB or smaller."; avatarInput.value = ""; return; }
        discardPending();
        pendingFile = file;
        pendingUrl = URL.createObjectURL(file);
        paintPicture();
    });

    avatarCancel.addEventListener("click", () => {
        if (avatarBusy) return;
        discardPending();
        avatarError.textContent = "";
        paintPicture();
    });

    avatarSave.addEventListener("click", async () => {
        if (avatarBusy || !pendingFile) return;
        avatarBusy = true;
        avatarError.textContent = "";
        setBusy(avatarSave, true, "Save picture", "Uploading…");
        try {
            const updated = await api.uploadAvatar(pendingFile);
            profile.avatar = updated.avatar;
            discardPending();
            paintPicture();
            ui.layout.paintTopbarAvatar();
            ui.toast.success("Picture updated", "Your new profile picture is live.");
        } catch (error) {
            avatarError.textContent = error.fields?.avatar || error.message;
            if (error.code === "NETWORK") notifyError(error);
        } finally {
            avatarBusy = false;
            setBusy(avatarSave, false, "Save picture", "Uploading…");
        }
    });

    avatarRemove.addEventListener("click", async () => {
        if (avatarBusy) return;
        const ok = await ui.confirm({ title: "Remove your picture?", message: "Your initials will be shown instead.", confirmText: "Remove" });
        if (!ok) return;
        avatarBusy = true;
        avatarError.textContent = "";
        try {
            await api.removeAvatar();
            profile.avatar = "";
            paintPicture();
            ui.layout.paintTopbarAvatar();
            ui.toast.success("Picture removed", "");
        } catch (error) {
            avatarError.textContent = error.message;
        } finally {
            avatarBusy = false;
        }
    });

    // ===== Theme =====
    const radios = [...document.querySelectorAll('input[name="theme"]')];
    const syncThemeRadios = () => { for (const radio of radios) radio.checked = radio.value === ui.theme.getPref(); };
    document.addEventListener("devhub:theme", syncThemeRadios); // also follows the topbar toggle

    for (const radio of radios) {
        radio.addEventListener("change", async () => {
            if (!radio.checked) return;
            ui.theme.setPref(radio.value, { sync: false }); // applies at once
            try {
                profile.theme = await api.savePreferences({ theme: radio.value });
                ui.toast.success("Theme saved", `${radio.value[0].toUpperCase()}${radio.value.slice(1)} theme will be used whenever you log in.`);
            } catch (error) {
                ui.toast.warning("Saved on this device only", "We couldn't reach the server, so your theme wasn't saved to your account.");
            }
        });
    }

    // ===== Change password =====
    const passwordForm = $("password-form");
    const passwordSubmit = $("password-submit");
    const passwordHelper = createForm({
        form: passwordForm,
        fields: ["currentPassword", "newPassword", "confirmPassword"],
        mainError: $("password-form-error"),
        hints: { newPassword: "At least 8 characters, with a letter and a number." },
        validators: {
            currentPassword: (v) => (v ? "" : "Enter your current password."),
            newPassword: (v) => {
                if (v.length < 8) return "Use at least 8 characters.";
                if (v.length > 72) return "Use 72 characters or fewer.";
                if (!/^(?=.*[A-Za-z])(?=.*\d)/.test(v)) return "Add at least one letter and one number.";
                if (v === $("s-currentPassword").value) return "Choose a different password from your current one.";
                return "";
            },
            confirmPassword: (v) => (v && v === $("s-newPassword").value ? "" : "Passwords do not match.")
        }
    });

    let changingPassword = false;
    passwordForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (changingPassword || !passwordHelper.validate()) return;
        changingPassword = true;
        setBusy(passwordSubmit, true, "Update password", "Updating…");
        try {
            await api.changePassword({
                currentPassword: $("s-currentPassword").value,
                newPassword: $("s-newPassword").value,
                confirmPassword: $("s-confirmPassword").value
            });
            passwordForm.reset();
            for (const name of ["currentPassword", "newPassword", "confirmPassword"]) setError(name, "", name === "newPassword" ? "At least 8 characters, with a letter and a number." : "");
            ui.toast.success("Password changed", "Other devices have been logged out.");
        } catch (error) {
            passwordHelper.showServerError(error);
        } finally {
            changingPassword = false;
            setBusy(passwordSubmit, false, "Update password", "Updating…");
        }
    });

    // ===== Delete account =====
    const deleteForm = $("delete-form");
    const deleteSubmit = $("delete-submit");
    const deleteHelper = createForm({
        form: deleteForm,
        fields: ["deletePassword"],
        mainError: $("delete-form-error"),
        validators: { deletePassword: (v) => (v ? "" : "Enter your password to delete your account.") }
    });

    let deleting = false;
    deleteForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (deleting || !deleteHelper.validate()) return;
        const ok = await ui.confirm({
            title: "Delete your account?",
            message: "Your profile, projects, messages and notifications will be permanently deleted. This can't be undone.",
            confirmText: "Delete account"
        });
        if (!ok) return;

        deleting = true;
        setBusy(deleteSubmit, true, "Delete my account", "Deleting…");
        try {
            await api.deleteAccount($("s-deletePassword").value);
            window.location.replace("login.html?deleted=1");
        } catch (error) {
            deleting = false;
            setBusy(deleteSubmit, false, "Delete my account", "Deleting…");
            // the server's field is called "password"
            if (error.fields?.password) error.fields = { deletePassword: error.fields.password };
            deleteHelper.showServerError(error);
        }
    });

    load();
})();
