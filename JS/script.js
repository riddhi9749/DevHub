const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
const menuToggle = document.getElementById("menu-toggle");
const navLinks = document.getElementById("nav-links");

// Theme
function applyTheme(theme) {
    root.dataset.theme = theme;
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
    themeColor.content = theme === "dark" ? "#0b1020" : "#fbfcfe";
}

applyTheme(root.dataset.theme);

themeToggle.addEventListener("click", () => {
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    applyTheme(next);
    try {
        localStorage.setItem("theme", next);
    } catch (error) {
        // Storage is blocked: the theme still works for this visit
    }
});

// Mobile menu (not every page has one)
if (menuToggle && navLinks) {
    function setMenu(open) {
        navLinks.classList.toggle("open", open);
        menuToggle.setAttribute("aria-expanded", String(open));
    }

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
}