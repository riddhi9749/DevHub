// Database logic for users. Controllers call these functions; nothing here touches req or res.
const User = require("../models/User");
const Project = require("../models/Project");
const HttpError = require("../utils/HttpError");
const { presentUser } = require("../utils/presenters");

// A user can change ONLY these fields of their own profile (blocks mass assignment)
const PROFILE_FIELDS = ["bio", "skills", "github", "linkedin", "profileImage"];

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

async function getPublicProfile(id) {
    const user = await User.findById(id);
    if (!user) throw new HttpError(404, "User not found.");
    return toPublic(user);
}

// "user" is always the logged-in account (req.user), never an id from the request
async function updateMe(user, body) {
    const changes = pick(body, PROFILE_FIELDS);
    if (!Object.keys(changes).length) {
        throw new HttpError(400, "Send at least one of: bio, skills, github, linkedin, profileImage.");
    }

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

    // $addToSet makes following twice harmless
    const target = await User.findByIdAndUpdate(targetId, { $addToSet: { followers: user._id } }, { returnDocument: "after" });
    if (!target) throw new HttpError(404, "User not found.");
    await User.updateOne({ _id: user._id }, { $addToSet: { following: target._id } });

    return { following: true, followersCount: target.followers.length };
}

async function unfollow(user, targetId) {
    const target = await User.findByIdAndUpdate(targetId, { $pull: { followers: user._id } }, { returnDocument: "after" });
    if (!target) throw new HttpError(404, "User not found.");
    await User.updateOne({ _id: user._id }, { $pull: { following: target._id } });

    return { following: false, followersCount: target.followers.length };
}

async function deleteMe(user) {
    // Keep the data consistent: remove their projects, their likes and their follow links
    await Project.deleteMany({ author: user._id });
    await Project.updateMany({ likes: user._id }, { $pull: { likes: user._id } });
    await User.updateMany({}, { $pull: { followers: user._id, following: user._id } });
    await user.deleteOne();
}

module.exports = { listUsers, getPublicProfile, updateMe, getStats, follow, unfollow, deleteMe };
