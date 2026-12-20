const router = require("express").Router();
const controller = require("../controllers/projects.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate, optionalAuth } = require("../middleware/auth");

router.param("id", validateObjectId);

// Anyone can read. A valid token only adds "likedByMe".
router.get("/", optionalAuth, controller.list);
router.get("/:id", optionalAuth, controller.getOne);

// Logged-in users only. Update and delete also check that the user owns the project.
router.post("/", authenticate, controller.create);
router.put("/:id", authenticate, controller.update);
router.patch("/:id", authenticate, controller.update);
router.delete("/:id", authenticate, controller.remove);
router.post("/:id/like", authenticate, controller.like);
router.delete("/:id/like", authenticate, controller.unlike);

module.exports = router;
