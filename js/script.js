// Navbar behaviour shared by the landing page and the app pages: theme toggle, mobile menu, active link.
// Every element is optional, so the same file is safe on pages that do not have all of them.
const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const menuToggle = document.getElementById("menu-toggle");
const navLinks = document.getElementById("nav-links");

// Theme
function applyTheme(theme) {
    root.dataset.theme = theme;
    if (themeToggle) themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    if (themeColor) themeColor.content = theme === "dark" ? "#0b1020" : "#fbfcfe";
}

applyTheme(root.dataset.theme);

if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        const next = root.dataset.theme === "dark" ? "light" : "dark";
        applyTheme(next);
        try {
            localStorage.setItem("theme", next);
        } catch (error) {
            // Storage is blocked: the theme still works for this visit
        }
    });
}

// Mobile menu
function setMenu(open) {
    if (!navLinks || !menuToggle) return;
    navLinks.classList.toggle("open", open);
    menuToggle.setAttribute("aria-expanded", String(open));
}

if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
        setMenu(!navLinks.classList.contains("open"));
    });

    navLinks.addEventListener("click", (event) => {
        if (event.target.closest("a")) setMenu(false);
    });

    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && navLinks.classList.contains("open")) {
            setMenu(false);
            menuToggle.focus();
        }
    });

    // Tapping outside the open menu closes it
    document.addEventListener("click", (event) => {
        if (navLinks.classList.contains("open") && !event.target.closest(".navbar")) setMenu(false);
    });
}

// Highlights the menu link of the section being read (landing page only)
const anchorLinks = navLinks ? [...navLinks.querySelectorAll('a[href^="#"]')] : [];
const sections = anchorLinks.map((link) => document.getElementById(link.getAttribute("href").slice(1))).filter(Boolean);

function markActive(id) {
    for (const link of anchorLinks) {
        if (link.getAttribute("href") === `#${id}`) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
    }
}

if (sections.length && "IntersectionObserver" in window) {
    const visible = new Map();
    const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        // The section that shows the most wins; the first one wins a tie
        let best = "";
        let bestRatio = 0;
        for (const section of sections) {
            const ratio = visible.get(section.id) || 0;
            if (ratio > bestRatio) { best = section.id; bestRatio = ratio; }
        }
        markActive(best);
    }, { rootMargin: "-72px 0px -35% 0px", threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] });

    for (const section of sections) observer.observe(section);
}
