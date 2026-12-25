// Small experience upgrades shared by every page:
//  - a thin progress bar at the top while the app talks to the server
//  - a friendly hint when the server is slow to answer (free hosting wakes up from sleep)
// api.js reports each request with DevHubUI.progress.start() / .done().
(function () {
    const ui = (window.DevHubUI = window.DevHubUI || {});

    const SHOW_AFTER_MS = 150; // quick requests do not flash a bar
    const SLOW_AFTER_MS = 6000;
    const HINT_COOLDOWN_MS = 90000;

    let active = 0;
    let bar = null;
    let showTimer = 0;
    let slowTimer = 0;
    let lastHint = 0;

    function ensureBar() {
        if (bar) return bar;
        bar = document.createElement("div");
        bar.className = "progress-bar";
        bar.setAttribute("role", "progressbar");
        bar.setAttribute("aria-label", "Loading");
        bar.setAttribute("aria-hidden", "true");
        document.body.append(bar);
        return bar;
    }

    function start() {
        active += 1;
        if (active > 1) return;
        showTimer = setTimeout(() => ensureBar().classList.add("active"), SHOW_AFTER_MS);
        slowTimer = setTimeout(() => {
            if (!active || Date.now() - lastHint < HINT_COOLDOWN_MS) return;
            lastHint = Date.now();
            ui.toast?.info("Waking up the server", "The free hosting plan sleeps when idle. This can take up to a minute, only the first time.");
        }, SLOW_AFTER_MS);
    }

    function done() {
        active = Math.max(active - 1, 0);
        if (active) return;
        clearTimeout(showTimer);
        clearTimeout(slowTimer);
        if (bar) bar.classList.remove("active");
    }

    ui.progress = { start, done };
})();
