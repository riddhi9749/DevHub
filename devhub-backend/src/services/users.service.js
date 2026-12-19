// Database logic for users. Controllers call these functions; nothing here touches req or res.
const User = require("../models/User");
const Project = require("../models/Project");
const HttpError = require("../utils/HttpError");

// Only these fields can be set from a request body (blocks mass assignment)
const EDITABLE = ["fullName", "email", "password", "bio", "skills", "github", "linkedin", "profileImage"];

const pick = (body, keys) =>
    Object.fromEntries(keys.filter((key) => body && Object.prototype.hasOwnProperty.call(body, key)).map((key) => [key, body[key]]));

const toPositiveInt = (value, fallback, max) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), max);

async function listUsers(query = {}) {
    const page = toPositiveInt(query.page, 1, 10000);
    const limit = toPositiveInt(query.limit, 50, 100);

    const [users, total] = await Promise.all([
        User.find().sort({ createdAt: 1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        User.countDocuments()
    ]);
    return { items: users.map((user) => user.toJSON()), meta: { total, page, limit, pages: Math.ceil(total / limit) } };
}

async function getUserById(id) {
    const user = await User.findById(id);
    if (!user) throw new HttpError(404, "User not found.");
    return user;
}

// Until login exists (Day 9), "the current user" is the oldest account.
// Replace this with req.user once authentication is added.
async function getCurrentUser() {
    const user = await User.findOne().sort({ createdAt: 1, _id: 1 });
    if (!user) throw new HttpError(404, "No user exists yet. Create one with POST /api/users or run: npm run seed");
    return user;
}

async function createUser(body) {
    const user = await User.create(pick(body, EDITABLE));
    return user.toJSON();
}

async function updateUser(id, body) {
    const changes = pick(body, EDITABLE);
    if (!Object.keys(changes).length) throw new HttpError(400, "Send at least one field to update.");

    const user = await getUserById(id);
    user.set(changes);
    await user.save(); // runs validation and re-hashes the password if it changed
    return user.toJSON();
}

async function deleteUser(id) {
    const user = await getUserById(id);
    // Keep the data consistent: remove their projects and their likes on other projects
    await Project.deleteMany({ author: user._id });
    await Project.updateMany({ likes: user._id }, { $pull: { likes: user._id } });
    await user.deleteOne();
}

module.exports = { listUsers, getUserById, getCurrentUser, createUser, updateUser, deleteUser };
