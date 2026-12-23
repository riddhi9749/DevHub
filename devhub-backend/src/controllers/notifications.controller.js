const service = require("../services/notifications.service");

async function list(req, res) {
    const { items, meta } = await service.listNotifications(req.user, req.query);
    res.json({ data: items, meta });
}

async function read(req, res) {
    res.json(await service.markRead(req.user, req.params.id));
}

async function readAll(req, res) {
    res.json(await service.markAllRead(req.user));
}

module.exports = { list, read, readAll };
