const service = require("../services/users.service");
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

async function removeMe(req, res) {
    await service.deleteMe(req.user);
    clearAuthCookie(res);
    res.json({ message: "Your account was deleted." });
}

async function follow(req, res) {
    res.json(await service.follow(req.user, req.params.id));
}

async function unfollow(req, res) {
    res.json(await service.unfollow(req.user, req.params.id));
}

module.exports = { saved, list, getOne, me, stats, updateMe, removeMe, follow, unfollow };
