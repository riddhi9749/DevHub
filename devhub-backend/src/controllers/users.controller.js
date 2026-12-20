const service = require("../services/users.service");
const { clearAuthCookie } = require("../utils/token");

async function list(req, res) {
    const { items, meta } = await service.listUsers(req.query);
    res.json({ data: items, meta });
}

async function getOne(req, res) {
    res.json({ data: await service.getPublicProfile(req.params.id) });
}

function me(req, res) {
    res.json({ data: req.user.toJSON() });
}

async function updateMe(req, res) {
    res.json({ message: "Profile updated.", data: await service.updateMe(req.user, req.body) });
}

async function removeMe(req, res) {
    await service.deleteMe(req.user);
    clearAuthCookie(res);
    res.json({ message: "Your account was deleted." });
}

module.exports = { list, getOne, me, updateMe, removeMe };
