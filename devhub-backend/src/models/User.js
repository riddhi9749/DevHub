const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const { isWebUrl, urlField, uniqueList, jsonOptions } = require("../utils/schemaHelpers");

const userSchema = new mongoose.Schema(
    {
        fullName: {
            type: String,
            required: [true, "Full name is required."],
            trim: true,
            minlength: [2, "Full name must be at least 2 characters."],
            maxlength: [80, "Full name must be 80 characters or fewer."]
        },
        email: {
            type: String,
            required: [true, "Email is required."],
            unique: true,
            lowercase: true,
            trim: true,
            maxlength: [120, "Email must be 120 characters or fewer."],
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address."]
        },
        password: {
            type: String,
            required: [true, "Password is required."],
            minlength: [8, "Password must be at least 8 characters."],
            maxlength: [72, "Password must be 72 characters or fewer."], // bcrypt ignores anything longer
            validate: [
                {
                    validator: (value) => /[A-Za-z]/.test(value) && /\d/.test(value),
                    message: "Password must contain at least one letter and one number."
                },
                {
                    // bcrypt only reads the first 72 BYTES: accented letters and emoji take more than one byte each
                    validator: (value) => Buffer.byteLength(value, "utf8") <= 72,
                    message: "Password is too long. Use 72 bytes or fewer (accented letters and emoji count as more than one)."
                }
            ],
            select: false // never returned by queries unless asked for with .select("+password")
        },
        bio: {
            type: String,
            trim: true,
            default: "",
            maxlength: [300, "Bio must be 300 characters or fewer."]
        },
        skills: {
            type: [{ type: String, trim: true, maxlength: [30, "Each skill must be 30 characters or fewer."] }],
            default: [],
            validate: {
                validator: (skills) => skills.length <= 20,
                message: "You can list up to 20 skills."
            }
        },
        github: urlField("GitHub link"),
        linkedin: urlField("LinkedIn link"),
        // Either a link to an image on the web, or the path of a picture uploaded through the API
        profileImage: {
            type: String,
            trim: true,
            default: "",
            maxlength: [200, "Profile image must be 200 characters or fewer."],
            validate: {
                validator: (value) => value === "" || isWebUrl(value) || /^\/uploads\/avatars\/[\w.-]+$/.test(value),
                message: "Profile image must be an uploaded picture or a full link starting with https://"
            }
        },
        // "system" follows the device; the browser applies it, the server only remembers the choice
        theme: {
            type: String,
            enum: { values: ["light", "dark", "system"], message: "Theme must be light, dark or system." },
            default: "system"
        },
        // Login tokens issued before this moment stop working (set when the password changes)
        passwordChangedAt: { type: Date, default: null },
        // Ids of the users who follow this user, and of the users this user follows
        followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        // Ids of the projects this user bookmarked
        saved: [{ type: mongoose.Schema.Types.ObjectId, ref: "Project" }],
        // When the user's last browser tab disconnected (shown as "Last seen" in messages)
        lastSeenAt: { type: Date, default: null }
    },
    { timestamps: true, toJSON: jsonOptions }
);

userSchema.pre("validate", function () {
    this.skills = uniqueList(this.skills);
});

// Hash the password whenever it is new or changed (validation already checked the plain text).
// 12 rounds is a strong, current default; the plain text is never stored.
userSchema.pre("save", async function () {
    if (!this.isModified("password")) return;
    this.password = await bcrypt.hash(this.password, 12);
});

// Load the user with .select("+password"), then call user.comparePassword(input)
userSchema.methods.comparePassword = function (plainPassword) {
    return bcrypt.compare(plainPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);
