const router = require("express").Router();
const controller = require("../controllers/projects.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate, optionalAuth } = require("../middleware/auth");
const { uploadThumbnail } = require("../middleware/upload");

router.param("id", validateObjectId);

// Anyone can read. A valid token only adds "likedByMe", "isOwner" and "authorFollowed".
router.get("/", optionalAuth, controller.list);
router.get("/technologies", optionalAuth, controller.technologies);

// "/my" must stay above "/:id"
router.get("/my", authenticate, controller.mine);

router.get("/:id", optionalAuth, controller.getOne);

// Logged-in users only. Update and delete also check that the user owns the project.
// The upload middleware runs after authenticate, so only logged-in users can send files.
router.post("/", authenticate, uploadThumbnail, controller.create);
router.put("/:id", authenticate, uploadThumbnail, controller.update);
router.patch("/:id", authenticate, uploadThumbnail, controller.update);
router.delete("/:id", authenticate, controller.remove);
router.post("/:id/save", authenticate, controller.save);
router.delete("/:id/save", authenticate, controller.unsave);
router.post("/:id/like", authenticate, controller.like);
router.delete("/:id/like", authenticate, controller.unlike);

module.exports = router;
