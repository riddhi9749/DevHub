// Entry point: load settings, check them, connect to MongoDB, then start listening.
require("dotenv").config({ quiet: true });
const http = require("http");
const app = require("./src/app");
const realtime = require("./src/realtime");
const { validateEnv } = require("./src/config/env");
const { connectDB, disconnectDB } = require("./src/config/db");

const PORT = process.env.PORT || 5000;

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
        console.error(`Could not connect to MongoDB: ${error.message}`);
        process.exit(1);
    }

    // Express and Socket.IO share one HTTP server (and one port)
    const server = http.createServer(app);
    realtime.init(server);
    server.listen(PORT, () => {
        console.log(`DevHub API running at http://localhost:${PORT}/api`);
    });

    // Finish open requests and close the database cleanly on Ctrl+C or a restart
    const shutdown = (signal) => {
        console.log(`${signal} received. Shutting down...`);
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
