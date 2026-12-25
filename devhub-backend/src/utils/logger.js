// Small logger with no dependencies. Development: readable lines. Production: one JSON object per line,
// which Render's log viewer (and any log tool) can search and filter.
const isProduction = () => process.env.NODE_ENV === "production";

function write(level, message, meta = {}) {
    const stream = level === "error" || level === "warn" ? console.error : console.log;
    if (isProduction()) {
        stream(JSON.stringify({ time: new Date().toISOString(), level, message, ...meta }));
        return;
    }
    const details = Object.entries(meta)
        .filter(([key, value]) => value !== undefined && key !== "stack")
        .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : value}`)
        .join(" ");
    stream(`[${level}] ${message}${details ? ` ${details}` : ""}`);
    if (meta.stack) stream(meta.stack);
}

module.exports = {
    info: (message, meta) => write("info", message, meta),
    warn: (message, meta) => write("warn", message, meta),
    error: (message, meta) => write("error", message, meta)
};
