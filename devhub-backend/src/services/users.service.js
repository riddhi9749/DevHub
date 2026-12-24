// Database logic for users. Controllers call these functions; nothing here touches req or res.
const User = require("../models/User");
const Project = require("../models/Project");
const HttpError = require("../utils/HttpError");
const { presentUser } = require("../utils/presenters");
const bcrypt = require("bcryptjs");
const { signToken } = require("../utils/token");
const { saveAvatarImage, deleteAvatarImage, deleteProjectImage, isAvatarPath } = require("../utils/imageUpload");
const { notify } = require("./notifications.service");
const { removeUserData } = require("./messages.service");

// A user can change ONLY these fields of their own profile (blocks mass assignment)
const PROFILE_FIELDS = ["fullName", "bio", "skills", "github", "linkedin"]; // the picture has its own upload endpoint

// What other people may see. Never the email.
const PUBLIC_FIELDS = ["id", "fullName", "bio", "skills", "github", "linkedin", "profileImage", "createdAt"];

const pick = (body, keys) =>
    Object.fromEntries(keys.filter((key) => body && Object.prototype.hasOwnProperty.call(body, key)).map((key) => [key, body[key]]));

const toPublic = (user) => {
    const json = user.toJSON();
    return { ...pick(json, PUBLIC_FIELDS), followersCount: (json.followers || []).length };
};

const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

async function listUsers(query = {}) {
    const page = toPositiveInt(query.page, 1, 10000);
    const limit = toPositiveInt(query.limit, 50, 100);

    const [users, total] = await Promise.all([
        User.find().sort({ createdAt: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        User.countDocuments()
    ]);
    return { items: users.map(toPublic), meta: { total, page, limit, pages: Math.ceil(total / limit) } };
}

// Public profile plus the numbers shown on it. "viewer" is the logged-in user, if any.
async function getPublicProfile(id, viewer) {
    const user = await User.findById(id);
    if (!user) throw new HttpError(404, "User not found.");

    const [row] = await Project.aggregate([
        { $match: { author: user._id } },
        { $group: { _id: null, totalProjects: { $sum: 1 }, totalLikes: { $sum: { $size: { $ifNull: ["$likes", []] } } } } }
    ]);

    return {
        ...toPublic(user),
        followingCount: user.following.length,
        totalProjects: row ? row.totalProjects : 0,
        totalLikes: row ? row.totalLikes : 0,
        isOwner: Boolean(viewer && viewer._id.equals(user._id)),
        isFollowing: Boolean(viewer && user.followers.some((followerId) => followerId.equals(viewer._id)))
    };
}

// "user" is always the logged-in account (req.user), never an id from the request
async function updateMe(user, body) {
    const changes = pick(body, PROFILE_FIELDS);
    if (!Object.keys(changes).length) {
        throw new HttpError(400, "Send at least one of: fullName, bio, skills, github, linkedin.");
    }

    // Reject wrong types up front instead of letting them be cast into something odd
    const errors = {};
    for (const [key, value] of Object.entries(changes)) {
        if (key === "skills") {
            if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) errors.skills = "Skills must be a list of text values.";
        } else if (typeof value !== "string") {
            errors[key] = "Must be text.";
        }
    }
    if (Object.keys(errors).length) throw new HttpError(422, "Please fix the highlighted fields.", errors, "VALIDATION_ERROR");

    user.set(changes);
    await user.save({ validateModifiedOnly: true });
    return presentUser(user);
}

// The numbers on the dashboard, counted from the database
async function getStats(user) {
    const [row] = await Project.aggregate([
        { $match: { author: user._id } },
        { $group: { _id: null, totalProjects: { $sum: 1 }, totalLikes: { $sum: { $size: { $ifNull: ["$likes", []] } } } } }
    ]);

    return {
        totalProjects: row ? row.totalProjects : 0,
        totalLikes: row ? row.totalLikes : 0,
        followers: user.followers.length,
        following: user.following.length
    };
}

async function follow(user, targetId) {
    if (user._id.equals(targetId)) {
        throw new HttpError(400, "You can't follow yourself.", null, "SELF_FOLLOW");
    }

    const alreadyFollowing = user.following.some((id) => id.equals(targetId));

    // $addToSet makes following twice harmless
    const target = await User.findByIdAndUpdate(targetId, { $addToSet: { followers: user._id } }, { returnDocument: "after" });
    if (!target) throw new HttpError(404, "User not found.");
    await User.updateOne({ _id: user._id }, { $addToSet: { following: target._id } });
    if (!alreadyFollowing) await notify({ recipient: target._id, actor: user._id, type: "follow" });

    return { following: true, followersCount: target.followers.length };
}

async function unfollow(user, targetId) {
    const target = await User.findByIdAndUpdate(targetId, { $pull: { followers: user._id } }, { returnDocument: "after" });
    if (!target) throw new HttpError(404, "User not found.");
    await User.updateOne({ _id: user._id }, { $pull: { following: target._id } });

    return { following: false, followersCount: target.followers.length };
}

// ===== Settings: picture, password, theme, account =====

const THEMES = ["light", "dark", "system"];
const fieldError = (field, message, status = 422) => new HttpError(status, "Please fix the highlighted fields.", { [field]: message }, "VALIDATION_ERROR");

// Replaces the profile picture. The old uploaded file is deleted once the new one is saved.
async function setAvatar(user, file) {
    if (!file) throw fieldError("avatar", "Choose an image first.");

    const path = await saveAvatarImage(file);
    const previous = user.profileImage;
    try {
        user.profileImage = path;
        await user.save({ validateModifiedOnly: true });
    } catch (error) {
        await deleteAvatarImage(path); // do not leave an orphan file behind
        throw error;
    }
    if (previous !== path && isAvatarPath(previous)) await deleteAvatarImage(previous);
    return presentUser(user);
}

async function removeAvatar(user) {
    const previous = user.profileImage;
    user.profileImage = "";
    await user.save({ validateModifiedOnly: true });
    if (isAvatarPath(previous)) await deleteAvatarImage(previous);
    return presentUser(user);
}

async function updatePreferences(user, body = {}) {
    if (typeof body.theme !== "string" || !THEMES.includes(body.theme)) {
        throw fieldError("theme", "Theme must be light, dark or system.");
    }
    user.theme = body.theme;
    await user.save({ validateModifiedOnly: true });
    return presentUser(user);
}

// Needs the current password. Every login token issued before this moment stops working,
// and the caller receives a fresh token so this browser stays logged in.
async function changePassword(user, body = {}) {
    const { currentPassword, newPassword, confirmPassword } = body;

    for (const [name, value] of Object.entries({ currentPassword, newPassword })) {
        if (typeof value !== "string" || !value) throw fieldError(name, name === "currentPassword" ? "Enter your current password." : "Enter a new password.");
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) throw fieldError("confirmPassword", "Passwords do not match.");

    const account = await User.findById(user._id).select("+password");
    if (!(await bcrypt.compare(currentPassword, account.password))) {
        throw fieldError("currentPassword", "Your current password is incorrect."); // 422, not 401: the user IS logged in
    }
    if (currentPassword === newPassword) throw fieldError("newPassword", "Choose a password you haven't used just now.");

    account.password = newPassword; // validated by the model, then hashed by its save hook
    account.passwordChangedAt = new Date(Math.floor(Date.now() / 1000) * 1000);
    await account.save();

    return { user: presentUser(account), token: signToken(account) };
}

// Needs the password, so a stolen login token alone cannot delete an account
async function deleteMe(user, password) {
    if (typeof password !== "string" || !password) throw fieldError("password", "Enter your password to delete your account.");

    const account = await User.findById(user._id).select("+password");
    if (!(await bcrypt.compare(password, account.password))) throw fieldError("password", "That password is incorrect.");

    // Keep the data consistent: remove their projects (and other people's bookmarks of them),
    // their likes and their follow links
    const owned = await Project.find({ author: user._id }).select("_id thumbnail");
    await User.updateMany({}, { $pull: { saved: { $in: owned.map((project) => project._id) } } });
    await Project.deleteMany({ author: user._id });
    await Promise.all(owned.map((project) => deleteProjectImage(project.thumbnail)));
    await Project.updateMany({ likes: user._id }, { $pull: { likes: user._id } });
    await User.updateMany({}, { $pull: { followers: user._id, following: user._id } });
    await removeUserData(user._id); // their conversations, messages and notifications
    await deleteAvatarImage(account.profileImage);
    await account.deleteOne();
}

module.exports = { listUsers, getPublicProfile, updateMe, getStats, follow, unfollow, setAvatar, removeAvatar, updatePreferences, changePassword, deleteMe };
