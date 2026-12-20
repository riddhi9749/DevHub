// Everything about login tokens (JWT) and the login cookie lives here.
const jwt = require("jsonwebtoken");

const COOKIE_NAME = "devhub_token";
const ISSUER = "devhub-api";
const ALGORITHM = "HS256"; // pinned on sign AND verify, so a forged "alg" in a token is rejected

function signToken(user) {
    return jwt.sign({}, process.env.JWT_SECRET, {
        subject: String(user._id),
        issuer: ISSUER,
        algorithm: ALGORITHM,
        expiresIn: process.env.JWT_EXPIRES_IN || "7d"
    });
}

// Throws TokenExpiredError or JsonWebTokenError when the token is not acceptable
function verifyToken(token) {
    return jwt.verify(token, process.env.JWT_SECRET, { issuer: ISSUER, algorithms: [ALGORITHM] });
}

// "Authorization: Bearer <token>" wins; the httpOnly cookie is the fallback for same-site deployments
function readToken(req) {
    const [scheme, value] = (req.headers.authorization || "").split(" ");
    if (scheme && scheme.toLowerCase() === "bearer" && value) return value.trim();
    return (req.cookies && req.cookies[COOKIE_NAME]) || null;
}

function baseCookieOptions() {
    return {
        httpOnly: true, // JavaScript on the page can never read this cookie
        secure: process.env.NODE_ENV === "production",
        sameSite: (process.env.COOKIE_SAMESITE || "lax").toLowerCase(),
        path: "/"
    };
}

// Without "remember" this is a session cookie that disappears when the browser closes
function setAuthCookie(res, token, remember = false) {
    const options = baseCookieOptions();
    if (remember) options.maxAge = Math.max(jwt.decode(token).exp * 1000 - Date.now(), 0);
    res.cookie(COOKIE_NAME, token, options);
}

function clearAuthCookie(res) {
    res.clearCookie(COOKIE_NAME, baseCookieOptions());
}

module.exports = { signToken, verifyToken, readToken, setAuthCookie, clearAuthCookie };
