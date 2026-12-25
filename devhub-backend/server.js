// Entry point: load settings, check them, connect to MongoDB, then start listening.
require("dotenv").config({ quiet: true });
const http = require("http");
const app = require("./src/app");
const realtime = require("./src/realtime");
const logger = require("./src/utils/logger");
const { validateEnv } = require("./src/config/env");
const { connectDB, disconnectDB } = require("./src/config/db");

const PORT = process.env.PORT || 5000;

// A bug that nobody caught must never fail silently: log it, then restart cleanly (Render restarts the service)
process.on("unhandledRejection", (reason) => {
    logger.error("Unhandled promise rejection", { error: reason instanceof Error ? reason.message : String(reason), stack: reason instanceof Error ? reason.stack : undefined });
});
process.on("uncaughtException", (error) => {
    logger.error("Uncaught exception", { error: error.message, stack: error.stack });
    process.exit(1);
});

async function start() {
    try {
        validateEnv();
    } catch (error) {
        console.error(`Configuration problem:\n${error.message}`);
        process.exit(1);
    }

    try {
        await connectDB();
    } catch (error) {
        logger.error(`Could not connect to MongoDB: ${error.message}`);
        process.exit(1);
    }

    // Express and Socket.IO share one HTTP server (and one port)
    const server = http.createServer(app);
    // Render's load balancer closes idle connections after 60 seconds: keep ours open a little longer
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;
    realtime.init(server);
    server.listen(PORT, "0.0.0.0", () => {
        logger.info(`DevHub API running at http://localhost:${PORT}/api`, { environment: process.env.NODE_ENV || "development" });
        if (!process.env.GEMINI_API_KEY) logger.warn("GEMINI_API_KEY is not set: the AI tools will show a 'not set up' message.");
    });

    // Finish open requests and close the database cleanly on Ctrl+C or a restart
    const shutdown = (signal) => {
        logger.info(`${signal} received. Shutting down...`);
        server.close(async () => {
            await realtime.close();
            await disconnectDB();
            process.exit(0);
        });
        setTimeout(() => process.exit(1), 10000).unref();
    };
    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start();
