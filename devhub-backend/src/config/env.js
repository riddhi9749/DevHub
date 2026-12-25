// Reads and checks the settings the server needs, so a problem shows up at startup
// instead of on the first login attempt. Development is forgiving; production is strict.
const isProduction = () => process.env.NODE_ENV === "production";

function validateEnv() {
    const problems = [];

    if (!process.env.MONGODB_URI) {
        problems.push("MONGODB_URI is missing. Add it to your .env file (or the Render environment).");
    }

    const secret = process.env.JWT_SECRET || "";
    if (secret.length < 32 || /replace-with|changeme/i.test(secret)) {
        problems.push(
            "JWT_SECRET must be a random string of at least 32 characters. Generate one with:\n" +
            "  node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\""
        );
    }

    if (isProduction()) {
        if (!(process.env.CLIENT_ORIGIN || "").trim()) {
            problems.push("CLIENT_ORIGIN is required in production: the address of your frontend, for example https://devhub.vercel.app");
        }
        if (/localhost|127\.0\.0\.1/i.test(process.env.MONGODB_URI || "")) {
            problems.push("MONGODB_URI points at localhost. Use your MongoDB Atlas connection string in production.");
        }
        const sameSite = (process.env.COOKIE_SAMESITE || "lax").toLowerCase();
        if (!["lax", "strict", "none"].includes(sameSite)) {
            problems.push("COOKIE_SAMESITE must be lax, strict or none.");
        }
    }

    if (problems.length) throw new Error(problems.join("\n"));
}

module.exports = { validateEnv, isProduction };
