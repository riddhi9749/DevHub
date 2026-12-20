// Checks the settings the server cannot run safely without, so a problem shows up at startup
// instead of on the first login attempt.
function validateEnv() {
    const problems = [];

    if (!process.env.MONGODB_URI) {
        problems.push("MONGODB_URI is missing. Add it to your .env file.");
    }

    const secret = process.env.JWT_SECRET || "";
    if (secret.length < 32 || /replace-with|changeme/i.test(secret)) {
        problems.push(
            "JWT_SECRET must be a random string of at least 32 characters. Generate one with:\n" +
            "  node -e \"console.log(require('crypto').randomBytes(48).toString('base64url'))\""
        );
    }

    if (problems.length) throw new Error(problems.join("\n"));
}

module.exports = { validateEnv };
