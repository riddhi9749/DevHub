const service = require("../services/projects.service");

// req.user is the logged-in account set by the auth middleware (null on public routes without a token)

async function list(req, res) {
    const { items, meta } = await service.listProjects(req.query, req.user);
    res.json({ data: items, meta });
}

async function getOne(req, res) {
    res.json({ data: await service.getProject(req.params.id, req.user) });
}

async function create(req, res) {
    res.status(201).json({ data: await service.createProject(req.body, req.user) });
}

async function update(req, res) {
    res.json({ data: await service.updateProject(req.params.id, req.body, req.user) });
}

async function remove(req, res) {
    await service.deleteProject(req.params.id, req.user);
    res.json({ message: "Project deleted.", id: req.params.id });
}

async function like(req, res) {
    res.json(await service.setLike(req.params.id, true, req.user));
}

async function unlike(req, res) {
    res.json(await service.setLike(req.params.id, false, req.user));
}

module.exports = { list, getOne, create, update, remove, like, unlike };
