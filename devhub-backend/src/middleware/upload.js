// Reads one optional image from a multipart form. JSON requests pass straight through.
// Put these AFTER authenticate so strangers cannot upload files.
const multer = require("multer");
const HttpError = require("../utils/HttpError");

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function createUpload(field) {
    return multer({
        storage: multer.memoryStorage(), // checked first, written to disk only if it is a real image
        limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 20, fieldSize: 20 * 1024 },
        fileFilter(req, file, cb) {
            if (!ALLOWED_TYPES.has(file.mimetype)) {
                return cb(new HttpError(422, "Please fix the highlighted fields.", { [field]: "Use a JPG, PNG or WebP image." }));
            }
            cb(null, true);
        }
    }).single(field);
}

module.exports = { uploadThumbnail: createUpload("thumbnail"), uploadAvatar: createUpload("avatar"), MAX_IMAGE_BYTES };
