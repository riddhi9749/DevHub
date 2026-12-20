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

module.exports = { loginLimiter: createLimiter(), registerLimiter: createLimiter() };
