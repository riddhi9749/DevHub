const service = require("../services/users.service");

const list = (req, res) => res.json({ data: service.listUsers() });
const getOne = (req, res) => res.json({ data: service.getUserById(req.params.id) });

module.exports = { list, getOne };