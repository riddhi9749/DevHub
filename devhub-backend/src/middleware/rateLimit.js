// Slows down password guessing and signup spam: only FAILED attempts count, per IP address,
// and login and register each get their own counter.
const { rateLimit } = require("express-rate-limit");

const createLimiter = () =>
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: Number(process.env.AUTH_RATE_LIMIT_MAX) || 20,
        skipSuccessfulRequests: true,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        handler: (req, res) => {
            res.status(429).json({
                message: "Too many attempts. Please wait a few minutes and try again.",
                code: "RATE_LIMITED"
            });
        }
    });

// Chat spam protection: per logged-in user (routes using this run after authenticate)
const messageLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: Number(process.env.MESSAGE_RATE_LIMIT_MAX) || 60,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    validate: { keyGeneratorIpFallback: false },
    handler: (req, res) => {
        res.status(429).json({ message: "You're sending messages too fast. Please slow down.", code: "RATE_LIMITED" });
    }
});

// Per logged-in user. Password changes and AI calls (which cost money) get their own, stricter limits.
function userLimiter({ windowMs, limit, message }) {
    return rateLimit({
        windowMs,
        limit,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        keyGenerator: (req) => String(req.user._id),
        validate: { keyGeneratorIpFallback: false },
        handler: (req, res) => res.status(429).json({ message, code: "RATE_LIMITED" })
    });
}

const passwordLimiter = userLimiter({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.PASSWORD_RATE_LIMIT_MAX) || 5,
    message: "Too many password attempts. Please wait a few minutes and try again."
});

const aiLimiter = userLimiter({
    windowMs: 60 * 1000,
    limit: Number(process.env.AI_RATE_LIMIT_MAX) || 10,
    message: "You're using the AI tools too quickly. Please wait a moment and try again."
});

// A generous ceiling for the whole API, per IP address. The stricter limiters above sit on top of it.
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: Number(process.env.API_RATE_LIMIT_MAX) || 600,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => req.path === "/health",
    handler: (req, res) => {
        res.status(429).json({ message: "Too many requests. Please slow down and try again in a few minutes.", code: "RATE_LIMITED" });
    }
});

module.exports = { apiLimiter, loginLimiter: createLimiter(), registerLimiter: createLimiter(), messageLimiter, passwordLimiter, aiLimiter };
