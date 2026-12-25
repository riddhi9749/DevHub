// MongoDB connection. The connection string comes from .env (MONGODB_URI).
const mongoose = require("mongoose");
const logger = require("../utils/logger");

mongoose.set("strictQuery", true);

let closing = false; // true while we are shutting down on purpose

async function connectDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error("MONGODB_URI is not set. Add it to your .env file (see .env.example).");
    }

    mongoose.connection.on("error", (error) => logger.error("MongoDB error", { error: error.message }));
    mongoose.connection.on("disconnected", () => {
        if (!closing) logger.warn("MongoDB disconnected");
    });
    mongoose.connection.on("reconnected", () => logger.info("MongoDB reconnected"));

    // Fail fast (5 seconds) instead of hanging when the database is unreachable
    await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000,
        maxPoolSize: Number(process.env.MONGODB_POOL_SIZE) || 10, // connections kept open (Atlas free tier allows 500 in total)
        autoIndex: process.env.MONGOOSE_AUTO_INDEX ? process.env.MONGOOSE_AUTO_INDEX !== "false" : true
    });
    logger.info(`MongoDB connected: ${mongoose.connection.name}`);
}

async function disconnectDB() {
    closing = true;
    await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB };
