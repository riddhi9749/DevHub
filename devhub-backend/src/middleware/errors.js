// Every error leaves the API as JSON shaped { message, errors? }, which is what the frontend expects.
const mongoose = require("mongoose");
const HttpError = require("../utils/HttpError");

function notFound(req, res) {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

const isDatabaseDown = (err) =>
    ["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError"].includes(err.name) ||
    /buffering timed out/i.test(err.message || "");

// Express recognises an error handler by its four parameters
function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);

    // Malformed or oversized request body
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "The request body is not valid JSON." });
    }
    if (err.type === "entity.too.large") {
        return res.status(413).json({ message: "The request body is too large." });
    }

    // Errors thrown on purpose with new HttpError(status, message)
    if (err instanceof HttpError) {
        return res.status(err.status).json({ message: err.message, ...(err.errors && { errors: err.errors }) });
    }

    // Mongoose validation: one message per field
    if (err instanceof mongoose.Error.ValidationError) {
        const errors = {};
        for (const [path, problem] of Object.entries(err.errors)) {
            const field = path.split(".")[0];
            errors[field] = problem.name === "CastError" ? `Invalid value for ${field}.` : problem.message;
        }
        return res.status(422).json({ message: "Please fix the highlighted fields.", errors });
    }

    // Invalid ObjectId or wrong data type
    if (err instanceof mongoose.Error.CastError) {
        const message = err.path === "_id" ? "Invalid id." : `Invalid value for "${err.path}".`;
        return res.status(400).json({ message });
    }

    // Duplicate value in a unique field (for example an email that already exists)
    if (err.code === 11000) {
        const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || "value";
        return res.status(409).json({ message: `That ${field} is already in use.`, errors: { [field]: `That ${field} is already in use.` } });
    }

    // MongoDB cannot be reached
    if (isDatabaseDown(err)) {
        console.error("Database unavailable:", err.message);
        return res.status(503).json({ message: "The database is unavailable. Please try again shortly." });
    }

    // Anything else is a bug on our side: log the details, hide them from the client
    console.error(err);
    res.status(500).json({ message: "Something went wrong on the server." });
}

module.exports = { notFound, errorHandler };
