// Controllers handle HTTP only: read the request, call a service, send the response.
const service = require("../services/users.service");

async function list(req, res) {
    const { items, meta } = await service.listUsers(req.query);
    res.json({ data: items, meta });
}

async function me(req, res) {
    const user = await service.getCurrentUser();
    res.json({ data: user.toJSON() });
}

async function getOne(req, res) {
    const user = await service.getUserById(req.params.id);
    res.json({ data: user.toJSON() });
}

async function create(req, res) {
    const user = await service.createUser(req.body);
    res.status(201).json({ data: user });
}

async function update(req, res) {
    const user = await service.updateUser(req.params.id, req.body);
    res.json({ data: user });
}

async function remove(req, res) {
    await service.deleteUser(req.params.id);
    res.json({ message: "User deleted.", id: req.params.id });
}

module.exports = { list, me, getOne, create, update, remove };
