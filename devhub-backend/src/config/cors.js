// Which frontend addresses may call the API and open a socket from a browser.
// CLIENT_ORIGIN holds one or more addresses separated by commas:
//   https://devhub.vercel.app,https://www.mydomain.com
// "*.vercel.app" style entries match any subdomain (handy for Vercel preview deployments).
// An empty CLIENT_ORIGIN means "allow everything", which is only accepted while developing.
const clean = (value) => value.trim().replace(/\/+$/, ""); // a trailing slash is a common typo

const entries = (process.env.CLIENT_ORIGIN || "").split(",").map(clean).filter(Boolean);
const exact = new Set(entries.filter((entry) => !entry.includes("*")));
const patterns = entries
    .filter((entry) => entry.includes("*"))
    .map((entry) => {
        const withScheme = /^https?:\/\//i.test(entry) ? entry : `https://${entry}`; // "*.vercel.app" means https only
        return new RegExp(`^${withScheme.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[a-z0-9-]+")}$`, "i");
    });

function isAllowedOrigin(origin) {
    if (!entries.length) return true;
    return exact.has(origin) || patterns.some((pattern) => pattern.test(origin));
}

const corsOptions = {
    // Requests without an Origin header (curl, Render health checks, server to server) are not browser requests
    origin: (origin, callback) => callback(null, !origin || isAllowedOrigin(origin)),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400 // browsers may cache the preflight answer for a day
};

module.exports = { corsOptions, isAllowedOrigin };
