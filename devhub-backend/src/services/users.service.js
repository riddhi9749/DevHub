const { users } = require("../data/users");
const HttpError = require("../utils/HttpError");

function listUsers() {
    return users;
}

function getUserById(id) {
    const user = users.find((u) => String(u.id) === id);
    if (!user) throw new HttpError(404, "User not found.");
    return user;
}

module.exports = { listUsers, getUserById };