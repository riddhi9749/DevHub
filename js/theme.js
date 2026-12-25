// Theme preference: Light, Dark or System. The account stores it; this browser applies it.
// Load after script.js (which owns the topbar toggle) and before api.js.
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});
    const PREF_KEY = "devhub_theme_pref";
    const PREFS = ["light", "dark", "system"];
    const root = document.documentElement;
    const query = window.matchMedia("(prefers-color-scheme: dark)");

    const read = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
    const write = (key, value) => { try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ } };

    const getPref = () => (PREFS.includes(read(PREF_KEY)) ? read(PREF_KEY) : "system");
    const resolve = (pref) => (pref === "system" ? (query.matches ? "dark" : "light") : pref);

    function paint(theme) {
        root.dataset.theme = theme;
        write("theme", theme); // the landing page and script.js read this key
        const toggle = document.getElementById("theme-toggle");
        if (toggle) toggle.setAttribute("aria-pressed", String(theme === "dark"));
        const color = document.querySelector('meta[name="theme-color"]');
        if (color) color.content = theme === "dark" ? "#0b1020" : "#fbfcfe";
        document.dispatchEvent(new CustomEvent("devhub:theme", { detail: { pref: getPref(), theme } }));
    }

    // Applies a preference on this device. { sync: true } also saves it to the account (when logged in).
    function setPref(pref, { sync = true } = {}) {
        if (!PREFS.includes(pref)) return;
        write(PREF_KEY, pref);
        paint(resolve(pref));
        if (sync) save(pref);
    }

    let saving = Promise.resolve();
    function save(pref) {
        const { api, session } = window.DevHub || {};
        if (!api || !session?.isLoggedIn()) return Promise.resolve();
        saving = saving.then(() => api.savePreferences({ theme: pref })).catch(() => { /* the device keeps the choice */ });
        return saving;
    }

    // "System" follows the device, including when the device switches at sunset
    query.addEventListener("change", () => { if (getPref() === "system") paint(resolve("system")); });

    // The topbar toggle (handled by script.js) picks an explicit theme: remember it as the preference
    document.addEventListener("click", (event) => {
        if (!event.target.closest("#theme-toggle")) return;
        setTimeout(() => {
            const theme = root.dataset.theme === "dark" ? "dark" : "light";
            write(PREF_KEY, theme);
            document.dispatchEvent(new CustomEvent("devhub:theme", { detail: { pref: theme, theme } }));
            save(theme);
        }, 0);
    });

    if (read(PREF_KEY)) paint(resolve(getPref()));

    ui.theme = { getPref, resolve, setPref };
})();
