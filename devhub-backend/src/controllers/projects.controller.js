const service = require("../services/projects.service");

// req.user is the logged-in account set by the auth middleware (null on public routes without a token)

async function list(req, res) {
    const { items, meta } = await service.listProjects(req.query, req.user);
    res.json({ data: items, meta });
}

async function mine(req, res) {
    const { items, meta } = await service.listProjects(req.query, req.user, { mineOnly: true });
    res.json({ data: items, meta });
}

async function technologies(req, res) {
    res.json({ data: await service.listTechnologies(req.user, { mine: req.query.mine === "true" }) });
}

async function getOne(req, res) {
    res.json({ data: await service.getProject(req.params.id, req.user) });
}

async function create(req, res) {
    res.status(201).json({ message: "Project created.", data: await service.createProject(req.body, req.user, req.file) });
}

async function update(req, res) {
    res.json({ message: "Project updated.", data: await service.updateProject(req.params.id, req.body, req.user, req.file) });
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

async function save(req, res) {
    res.json(await service.setSaved(req.params.id, true, req.user));
}

async function unsave(req, res) {
    res.json(await service.setSaved(req.params.id, false, req.user));
}

module.exports = { save, unsave, list, mine, technologies, getOne, create, update, remove, like, unlike };
