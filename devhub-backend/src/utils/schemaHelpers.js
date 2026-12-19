// Small helpers shared by the Mongoose models.

const isWebUrl = (value) => {
    try { return ["http:", "https:"].includes(new URL(value).protocol); } catch (e) { return false; }
};

// A schema field for an optional web link. An empty string means "not provided".
const urlField = (label) => ({
    type: String,
    trim: true,
    default: "",
    maxlength: [200, `${label} must be 200 characters or fewer.`],
    validate: {
        validator: (value) => value === "" || isWebUrl(value),
        message: `${label} must be a full link starting with https://`
    }
});

// Trims, drops blanks and removes repeats such as "react" and "React"
const uniqueList = (list = []) => {
    const seen = new Set();
    return list
        .map((item) => String(item).trim())
        .filter((item) => item && !seen.has(item.toLowerCase()) && seen.add(item.toLowerCase()));
};

// What a document looks like in JSON responses: "id" instead of "_id", and never the password
const jsonOptions = {
    transform(doc, ret) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        return ret;
    }
};

module.exports = { isWebUrl, urlField, uniqueList, jsonOptions };
