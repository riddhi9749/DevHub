// Every error leaves the API as JSON shaped { message, errors? }, which is what the frontend expects.
const HttpError = require("../utils/HttpError");

function notFound(req, res) {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Express recognises an error handler by its four parameters
function errorHandler(err, req, res, next) {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "The request body is not valid JSON." });
    }
    if (err instanceof HttpError) {
        return res.status(err.status).json({ message: err.message, ...(err.errors && { errors: err.errors }) });
    }
    console.error(err);
    res.status(500).json({ message: "Something went wrong on the server." });
}

module.exports = { notFound, errorHandler };