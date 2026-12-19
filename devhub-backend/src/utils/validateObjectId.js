// Used with router.param("id", ...) so a bad id is rejected before any database query.
const HttpError = require("./HttpError");

const OBJECT_ID = /^[a-f\d]{24}$/i;

function validateObjectId(req, res, next, value) {
    if (!OBJECT_ID.test(value)) {
        return next(new HttpError(400, "Invalid id: expected a 24-character MongoDB id."));
    }
    next();
}

module.exports = validateObjectId;
