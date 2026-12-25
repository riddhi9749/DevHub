// Saving and deleting uploaded images (project thumbnails and profile pictures) on disk.
// The browser's file type claim is not trusted: the first bytes of the file decide what it really is.
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const HttpError = require("./HttpError");

// Where uploaded images live. On a host with a persistent disk (for example a Render Disk), set UPLOAD_DIR to its path.
const UPLOAD_ROOT = process.env.UPLOAD_DIR
    ? path.resolve(path.join(__dirname, "..", ".."), process.env.UPLOAD_DIR)
    : path.join(__dirname, "..", "..", "uploads");
const FOLDERS = {
    projects: { dir: path.join(UPLOAD_ROOT, "projects"), prefix: "/uploads/projects/", field: "thumbnail" },
    avatars: { dir: path.join(UPLOAD_ROOT, "avatars"), prefix: "/uploads/avatars/", field: "avatar" }
};

// "sharp" is optional. When it is installed, every upload is re-encoded as a resized WebP, which makes
// images several times smaller and removes hidden metadata (such as GPS data) and anything unusual inside the file.
// When it is missing, the original file is stored as it was uploaded.
let sharp = null;
try {
    sharp = require("sharp");
    sharp.cache(false);
} catch (error) {
    sharp = null;
}

const SIZES = {
    projects: { width: 1280, height: 720, fit: "inside", quality: 80 },
    avatars: { width: 512, height: 512, fit: "cover", quality: 85 }
};

// Returns { buffer, extension }
async function optimizeImage(kind, file, extension) {
    if (!sharp) return { buffer: file.buffer, extension };

    const size = SIZES[kind];
    try {
        const buffer = await sharp(file.buffer, { limitInputPixels: 40_000_000, failOn: "error" })
            .rotate() // applies the camera's orientation, then the metadata is dropped
            .resize({ width: size.width, height: size.height, fit: size.fit, withoutEnlargement: kind === "projects" })
            .webp({ quality: size.quality })
            .toBuffer();
        return { buffer, extension: "webp" };
    } catch (error) {
        throw new HttpError(422, "Please fix the highlighted fields.", { [FOLDERS[kind].field]: "That image is damaged or too large. Try another one." });
    }
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Returns "jpg", "png" or "webp", or null when the bytes are not one of those images
function detectImageType(buffer) {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
    if (buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return "png";
    if (buffer.length >= 12 && buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
    return null;
}

// Writes the upload under a random name and returns its public path (for example /uploads/projects/<id>.png)
async function saveImage(kind, file) {
    const folder = FOLDERS[kind];
    const extension = detectImageType(file.buffer);
    if (!extension) {
        throw new HttpError(422, "Please fix the highlighted fields.", { [folder.field]: "That file is not a valid JPG, PNG or WebP image." });
    }

    const image = await optimizeImage(kind, file, extension);

    await fs.mkdir(folder.dir, { recursive: true });
    const filename = `${crypto.randomUUID()}.${image.extension}`;
    await fs.writeFile(path.join(folder.dir, filename), image.buffer, { flag: "wx" });
    return folder.prefix + filename;
}

// Never trusts a path from the database: only the file name is used, inside the uploads folder
async function deleteImage(kind, publicPath) {
    const folder = FOLDERS[kind];
    if (typeof publicPath !== "string" || !publicPath.startsWith(folder.prefix)) return;
    try {
        await fs.unlink(path.join(folder.dir, path.basename(publicPath)));
    } catch (error) {
        if (error.code !== "ENOENT") console.error("Could not delete image:", error.message);
    }
}

const isAvatarPath = (value) => typeof value === "string" && /^\/uploads\/avatars\/[\w.-]+$/.test(value);

const saveProjectImage = (file) => saveImage("projects", file);
const deleteProjectImage = (publicPath) => deleteImage("projects", publicPath);
const saveAvatarImage = (file) => saveImage("avatars", file);
const deleteAvatarImage = (publicPath) => deleteImage("avatars", publicPath);

module.exports = { UPLOAD_ROOT, saveProjectImage, deleteProjectImage, saveAvatarImage, deleteAvatarImage, isAvatarPath, detectImageType };
