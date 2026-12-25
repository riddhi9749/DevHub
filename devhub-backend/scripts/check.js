// Pre-deployment check: npm run check
// Confirms the settings are valid and MongoDB (Atlas) can be reached, without starting the server.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const { validateEnv } = require("../src/config/env");

(async () => {
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    try {
        validateEnv();
        console.log("OK    Settings are valid.");
    } catch (error) {
        console.error(`FAIL  ${error.message.replace(/\n/g, "\n      ")}`);
        process.exit(1);
    }

    console.log(`${process.env.CLIENT_ORIGIN ? "OK   " : "WARN "} CLIENT_ORIGIN ${process.env.CLIENT_ORIGIN ? `= ${process.env.CLIENT_ORIGIN}` : "is empty (every website may call the API)"}`);
    console.log(`${process.env.GEMINI_API_KEY ? "OK   " : "WARN "} GEMINI_API_KEY ${process.env.GEMINI_API_KEY ? "is set" : "is missing (AI tools will be disabled)"}`);

    try {
        await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
        console.log(`OK    MongoDB reachable (database: ${mongoose.connection.name}).`);
    } catch (error) {
        console.error(`FAIL  Cannot reach MongoDB: ${error.message}`);
        console.error("      On Atlas: Network Access must allow your server (Render uses changing IPs, so allow 0.0.0.0/0), and the database user and password must be correct.");
        process.exit(1);
    } finally {
        await mongoose.disconnect();
    }
})();
