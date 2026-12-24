// authenticate: the route needs a logged-in user (401 otherwise).
// optionalAuth: the route works for everyone, but knows who is asking when a valid token is sent.
const User = require("../models/User");
const HttpError = require("../utils/HttpError");
const { verifyToken, readToken } = require("../utils/token");

const OBJECT_ID = /^[a-f\d]{24}$/i;

async function loadUser(token) {
    let payload;
    try {
        payload = verifyToken(token);
    } catch (error) {
        if (error.name === "TokenExpiredError") {
            throw new HttpError(401, "Your session has expired. Please log in again.", null, "TOKEN_EXPIRED");
        }
        throw new HttpError(401, "Invalid login token. Please log in again.", null, "TOKEN_INVALID");
    }

    if (!OBJECT_ID.test(payload.sub || "")) {
        throw new HttpError(401, "Invalid login token. Please log in again.", null, "TOKEN_INVALID");
    }

    // Look the user up on every request, so a deleted account loses access immediately
    const user = await User.findById(payload.sub);
    if (!user) {
        throw new HttpError(401, "This account no longer exists. Please sign up again.", null, "USER_NOT_FOUND");
    }

    // Changing the password logs out every other device: older tokens are no longer accepted
    if (user.passwordChangedAt && payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000)) {
        throw new HttpError(401, "Your password was changed. Please log in again.", null, "TOKEN_INVALID");
    }
    return user;
}

async function authenticate(req, res, next) {
    const token = readToken(req);
    if (!token) {
        throw new HttpError(401, "You must be logged in to do that.", null, "TOKEN_MISSING");
    }
    req.user = await loadUser(token);
    next();
}

async function optionalAuth(req, res, next) {
    req.user = null;
    const token = readToken(req);
    if (token) {
        try {
            req.user = await loadUser(token);
        } catch (error) {
            if (!(error instanceof HttpError)) throw error; // real failures (database down) still surface
            // A bad or expired token on a public route simply means "not logged in"
        }
    }
    next();
}

module.exports = { authenticate, optionalAuth };
