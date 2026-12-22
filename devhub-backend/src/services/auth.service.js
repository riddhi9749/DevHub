// Register and login logic. Nothing here touches req or res.
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const HttpError = require("../utils/HttpError");
const { signToken } = require("../utils/token");
const { presentUser } = require("../utils/presenters");

// A real bcrypt hash of a random string. It is compared against when the email does not exist,
// so "unknown email" and "wrong password" take the same time and cannot be told apart.
const DUMMY_HASH = "$2b$12$DubGx8ERpQ.hT/m77DUa9OYGKUE3FIkQIBG/97W2E4eYosTvlDYvW";

async function register(body = {}) {
    const { fullName, email, password, confirmPassword } = body;

    if (confirmPassword !== undefined && confirmPassword !== password) {
        throw new HttpError(422, "Please fix the highlighted fields.", { confirmPassword: "Passwords do not match." });
    }

    // Only these three fields are accepted from the public. The model checks the rest
    // (name length, email format, password strength) and the unique email index blocks duplicates.
    const user = await User.create({ fullName, email, password });
    return presentUser(user);
}

async function login(body = {}) {
    const { email, password } = body;

    // Must be plain strings: an object here could become a database query operator
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
        throw new HttpError(400, "Email and password are required.", null, "MISSING_CREDENTIALS");
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password");
    const passwordMatches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);

    if (!user || !passwordMatches) {
        throw new HttpError(401, "Incorrect email or password.", null, "INVALID_CREDENTIALS");
    }

    return { user: presentUser(user), token: signToken(user) };
}

module.exports = { register, login };
