// An error that carries an HTTP status code, so any file can say "respond with 404".
// "code" is a short machine-readable reason (for example TOKEN_EXPIRED) the frontend can act on.
class HttpError extends Error {
    constructor(status, message, errors = null, code = null) {
        super(message);
        this.status = status;
        this.errors = errors; // { fieldName: "message" } for validation problems
        this.code = code;
    }
}

module.exports = HttpError;
