// MongoDB connection. The connection string comes from .env (MONGODB_URI).
const mongoose = require("mongoose");

mongoose.set("strictQuery", true);

let closing = false; // true while we are shutting down on purpose

async function connectDB() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error("MONGODB_URI is not set. Add it to your .env file (see .env.example).");
    }

    mongoose.connection.on("error", (error) => console.error("MongoDB error:", error.message));
    mongoose.connection.on("disconnected", () => {
        if (!closing) console.warn("MongoDB disconnected.");
    });
    mongoose.connection.on("reconnected", () => console.log("MongoDB reconnected."));

    // Fail fast (5 seconds) instead of hanging when the database is unreachable
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    console.log(`MongoDB connected: ${mongoose.connection.name}`);
}

async function disconnectDB() {
    closing = true;
    await mongoose.connection.close();
}

module.exports = { connectDB, disconnectDB };
