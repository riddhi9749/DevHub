// Database logic for users. Controllers call these functions; nothing here touches req or res.
const User = require("../models/User");
const Project = require("../models/Project");
const HttpError = require("../utils/HttpError");

// A user can change ONLY these fields of their own profile (blocks mass assignment)
const PROFILE_FIELDS = ["bio", "skills", "github", "linkedin", "profileImage"];

// What other people may see. Never the email.
const PUBLIC_FIELDS = ["id", "fullName", "bio", "skills", "github", "linkedin", "profileImage", "createdAt"];

const pick = (body, keys) =>
    Object.fromEntries(keys.filter((key) => body && Object.prototype.hasOwnProperty.call(body, key)).map((key) => [key, body[key]]));

const toPublic = (user) => pick(user.toJSON(), PUBLIC_FIELDS);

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
    return user.toJSON();
}

async function deleteMe(user) {
    // Keep the data consistent: remove their projects and their likes on other projects
    await Project.deleteMany({ author: user._id });
    await Project.updateMany({ likes: user._id }, { $pull: { likes: user._id } });
    await user.deleteOne();
}

module.exports = { listUsers, getPublicProfile, updateMe, deleteMe };
