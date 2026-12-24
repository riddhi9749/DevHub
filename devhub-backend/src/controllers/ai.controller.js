const service = require("../services/ai.service");

async function projectDescription(req, res) {
    res.json({ data: await service.generateDescription(req.body) });
}

async function readme(req, res) {
    res.json({ data: await service.generateReadme(req.body) });
}

async function techStack(req, res) {
    res.json({ data: await service.suggestTechStack(req.body) });
}

module.exports = { projectDescription, readme, techStack };
