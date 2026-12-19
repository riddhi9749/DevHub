// An error that carries an HTTP status code, so any file can say "respond with 404".
class HttpError extends Error {
    constructor(status, message, errors = null) {
        super(message);
        this.status = status;
        this.errors = errors; // { fieldName: "message" } for validation problems
    }
}

module.exports = HttpError;
