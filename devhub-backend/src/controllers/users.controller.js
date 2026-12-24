const service = require("../services/users.service");
const { setAuthCookie } = require("../utils/token");
const projects = require("../services/projects.service");
const { presentUser } = require("../utils/presenters");
const { clearAuthCookie } = require("../utils/token");

async function list(req, res) {
    const { items, meta } = await service.listUsers(req.query);
    res.json({ data: items, meta });
}

async function getOne(req, res) {
    res.json({ data: await service.getPublicProfile(req.params.id, req.user) });
}

function me(req, res) {
    res.json({ data: presentUser(req.user) });
}

async function saved(req, res) {
    const { items, meta } = await projects.listProjects(req.query, req.user, { savedOnly: true });
    res.json({ data: items, meta });
}

async function stats(req, res) {
    res.json({ data: await service.getStats(req.user) });
}

async function updateMe(req, res) {
    res.json({ message: "Profile updated.", data: await service.updateMe(req.user, req.body) });
}

async function setAvatar(req, res) {
    res.json({ message: "Profile picture updated.", data: await service.setAvatar(req.user, req.file) });
}

async function removeAvatar(req, res) {
    res.json({ message: "Profile picture removed.", data: await service.removeAvatar(req.user) });
}

async function preferences(req, res) {
    res.json({ message: "Preferences saved.", data: await service.updatePreferences(req.user, req.body) });
}

async function password(req, res) {
    const { user, token } = await service.changePassword(req.user, req.body);
    setAuthCookie(res, token, req.body.remember === true);
    res.json({ message: "Password changed. Other devices were logged out.", token, data: user });
}

async function removeMe(req, res) {
    await service.deleteMe(req.user, req.body && req.body.password);
    clearAuthCookie(res);
    res.json({ message: "Your account was deleted." });
}

async function follow(req, res) {
    res.json(await service.follow(req.user, req.params.id));
}

async function unfollow(req, res) {
    res.json(await service.unfollow(req.user, req.params.id));
}

module.exports = { setAvatar, removeAvatar, preferences, password, saved, list, getOne, me, stats, updateMe, removeMe, follow, unfollow };
