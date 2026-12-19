const service = require("../services/projects.service");
const usersService = require("../services/users.service");

// Who is asking? Until login exists (Day 9) this is the placeholder "current user".
const viewer = () => usersService.getCurrentUser();

async function list(req, res) {
    const { items, meta } = await service.listProjects(req.query, await viewer());
    res.json({ data: items, meta });
}

async function getOne(req, res) {
    res.json({ data: await service.getProject(req.params.id, await viewer()) });
}

async function create(req, res) {
    res.status(201).json({ data: await service.createProject(req.body, await viewer()) });
}

async function update(req, res) {
    res.json({ data: await service.updateProject(req.params.id, req.body, await viewer()) });
}

async function remove(req, res) {
    await service.deleteProject(req.params.id);
    res.json({ message: "Project deleted.", id: req.params.id });
}

async function like(req, res) {
    res.json(await service.setLike(req.params.id, true, await viewer()));
}

async function unlike(req, res) {
    res.json(await service.setLike(req.params.id, false, await viewer()));
}

module.exports = { list, getOne, create, update, remove, like, unlike };
