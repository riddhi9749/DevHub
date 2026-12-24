const router = require("express").Router();
const controller = require("../controllers/users.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate, optionalAuth } = require("../middleware/auth");
const { uploadAvatar } = require("../middleware/upload");
const { passwordLimiter } = require("../middleware/rateLimit");

router.param("id", validateObjectId);

router.get("/", controller.list); // public profiles only
router.get("/me", authenticate, controller.me); // "/me" routes must stay above "/:id"
router.get("/me/stats", authenticate, controller.stats);
router.get("/me/saved", authenticate, controller.saved);
router.put("/me/avatar", authenticate, uploadAvatar, controller.setAvatar);
router.delete("/me/avatar", authenticate, controller.removeAvatar);
router.put("/me/preferences", authenticate, controller.preferences);
router.put("/me/password", authenticate, passwordLimiter, controller.password);
router.put("/me", authenticate, controller.updateMe);
router.patch("/me", authenticate, controller.updateMe);
router.delete("/me", authenticate, passwordLimiter, controller.removeMe); // needs { password }
router.post("/:id/follow", authenticate, controller.follow);
router.delete("/:id/follow", authenticate, controller.unfollow);
router.get("/:id", optionalAuth, controller.getOne); // public profile; a token only adds isOwner and isFollowing

module.exports = router;
