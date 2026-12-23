const service = require("../services/messages.service");

async function start(req, res) {
    const { conversation, created } = await service.startConversation(req.user, req.body && req.body.userId);
    res.status(created ? 201 : 200).json({ data: conversation });
}

async function list(req, res) {
    res.json({ data: await service.listConversations(req.user) });
}

async function getMessages(req, res) {
    const { items, meta } = await service.getMessages(req.params.conversationId, req.user, req.query);
    res.json({ data: items, meta });
}

async function send(req, res) {
    res.status(201).json({ data: await service.sendMessage(req.params.conversationId, req.user, req.body) });
}

async function read(req, res) {
    res.json(await service.markRead(req.params.conversationId, req.user));
}

module.exports = { start, list, getMessages, send, read };
