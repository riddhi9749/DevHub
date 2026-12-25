// Gives every request an id (also sent back as the X-Request-Id header, so a user's error report can be
// matched to the server log) and logs one line per finished request.
const crypto = require("crypto");
const logger = require("../utils/logger");

const QUIET_PATHS = new Set(["/api/health"]); // Render calls this every few seconds

function requestContext(req, res, next) {
    const incoming = req.get("x-request-id");
    req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
    res.setHeader("X-Request-Id", req.id);

    const started = process.hrtime.bigint();
    res.on("finish", () => {
        if (QUIET_PATHS.has(req.path) && res.statusCode < 400) return;
        if (req.path.startsWith("/uploads/") && res.statusCode < 400) return;

        const ms = Math.round(Number(process.hrtime.bigint() - started) / 1e6);
        const meta = { requestId: req.id, method: req.method, path: req.originalUrl.split("?")[0], status: res.statusCode, ms, user: req.user ? String(req.user._id) : undefined };
        if (res.statusCode >= 500) logger.error("request failed", meta);
        else if (res.statusCode >= 400) logger.warn("request rejected", meta);
        else logger.info("request", meta);
    });
    next();
}

module.exports = { requestContext };
