// Every error leaves the API as JSON shaped { message, errors?, code }, which is what the frontend expects.
const mongoose = require("mongoose");
const HttpError = require("../utils/HttpError");
const logger = require("../utils/logger");

const DEFAULT_CODES = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    409: "CONFLICT",
    413: "PAYLOAD_TOO_LARGE",
    422: "VALIDATION_ERROR",
    429: "RATE_LIMITED",
    503: "SERVICE_UNAVAILABLE"
};

const send = (res, status, { message, errors, code }) =>
    res.status(status).json({
        message,
        ...(errors && { errors }),
        code: code || DEFAULT_CODES[status] || "ERROR",
        ...(status >= 500 && res.req?.id && { requestId: res.req.id }) // quote this when reporting a problem
    });

function notFound(req, res) {
    send(res, 404, { message: `Route not found: ${req.method} ${req.originalUrl}`, code: "ROUTE_NOT_FOUND" });
}

const isDatabaseDown = (err) =>
    ["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError"].includes(err.name) ||
    /buffering timed out/i.test(err.message || "");

const isBrokenUpload = (err) =>
    /Unexpected end of form|Malformed part header|Boundary not found|Multipart: /i.test(err.message || "");

// Express recognises an error handler by its four parameters
function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);

    // Malformed or oversized request body
    if (err.type === "entity.parse.failed") {
        return send(res, 400, { message: "The request body is not valid JSON." });
    }
    if (err.type === "request.aborted" || err.type === "encoding.unsupported" || err.type === "charset.unsupported") {
        return send(res, 400, { message: "The request could not be read." });
    }
    if (err.type === "entity.too.large") {
        return send(res, 413, { message: "The request body is too large." });
    }

    // Errors thrown on purpose with new HttpError(status, message, errors, code)
    if (err instanceof HttpError) {
        return send(res, err.status, { message: err.message, errors: err.errors, code: err.code });
    }

    // Image upload problems (multer)
    if (err.name === "MulterError") {
        if (err.code === "LIMIT_FILE_SIZE") {
            return send(res, 413, {
                message: "The image is too large. The maximum size is 2 MB.",
                errors: { [err.field || "thumbnail"]: "Image must be 2 MB or smaller." },
                code: "FILE_TOO_LARGE"
            });
        }
        return send(res, 400, { message: "The upload could not be read.", errors: { thumbnail: "Upload one image file." }, code: "UPLOAD_ERROR" });
    }
    if (isBrokenUpload(err)) {
        return send(res, 400, { message: "The upload could not be read.", code: "UPLOAD_ERROR" });
    }

    // Safety net for token errors that were not turned into HttpError
    if (err.name === "TokenExpiredError") {
        return send(res, 401, { message: "Your session has expired. Please log in again.", code: "TOKEN_EXPIRED" });
    }
    if (err.name === "JsonWebTokenError" || err.name === "NotBeforeError") {
        return send(res, 401, { message: "Invalid login token. Please log in again.", code: "TOKEN_INVALID" });
    }

    // Mongoose validation: one message per field
    if (err instanceof mongoose.Error.ValidationError) {
        const errors = {};
        for (const [path, problem] of Object.entries(err.errors)) {
            const field = path.split(".")[0];
            errors[field] = problem.name === "CastError" ? `Invalid value for ${field}.` : problem.message;
        }
        return send(res, 422, { message: "Please fix the highlighted fields.", errors });
    }

    // Invalid ObjectId or wrong data type
    if (err instanceof mongoose.Error.CastError) {
        return send(res, 400, { message: err.path === "_id" ? "Invalid id." : `Invalid value for "${err.path}".` });
    }

    // Duplicate value in a unique field (for example an email that already exists)
    if (err.code === 11000) {
        const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || "value";
        const message = field === "email" ? "An account with this email already exists." : `That ${field} is already in use.`;
        return send(res, 409, { message, errors: { [field]: message }, code: field === "email" ? "EMAIL_TAKEN" : "DUPLICATE_VALUE" });
    }

    // MongoDB cannot be reached
    if (isDatabaseDown(err)) {
        logger.error("Database unavailable", { requestId: req.id, error: err.message });
        return send(res, 503, { message: "The database is unavailable. Please try again shortly." });
    }

    // Anything else is a bug on our side: log the details, hide them from the client
    logger.error("Unhandled error", { requestId: req.id, method: req.method, path: req.originalUrl.split("?")[0], user: req.user ? String(req.user._id) : undefined, error: err.message, stack: err.stack });
    send(res, 500, { message: "Something went wrong on the server. Please try again.", code: "SERVER_ERROR" });
}

module.exports = { notFound, errorHandler };
