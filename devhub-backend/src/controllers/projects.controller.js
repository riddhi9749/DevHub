const service = require("../services/projects.service");

const list = (req, res) => res.json({ data: service.listProjects() });
const create = (req, res) => res.status(201).json({ data: service.createProject(req.body) });
const like = (req, res) => res.json(service.setLike(req.params.id, true));
const unlike = (req, res) => res.json(service.setLike(req.params.id, false));

module.exports = { list, create, like, unlike };