const router = require("express").Router();
const controller = require("../controllers/ai.controller");
const { authenticate } = require("../middleware/auth");
const { aiLimiter } = require("../middleware/rateLimit");

// AI calls cost money: only logged-in users, and only a few per minute
router.use(authenticate, aiLimiter);

router.post("/project-description", controller.projectDescription);
router.post("/readme", controller.readme);
router.post("/tech-stack", controller.techStack);

module.exports = router;
