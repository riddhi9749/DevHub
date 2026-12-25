const mongoose = require("mongoose");

const STATES = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };

// Used by Render's health check and by uptime monitors. Reveals nothing sensitive.
function check(req, res) {
    const database = STATES[mongoose.connection.readyState] || "unknown";
    const healthy = database === "connected";

    res.set("Cache-Control", "no-store");
    res.status(healthy ? 200 : 503).json({
        status: healthy ? "ok" : "degraded",
        database,
        uptimeSeconds: Math.round(process.uptime())
    });
}

module.exports = { check };
