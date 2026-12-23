const router = require("express").Router();
const controller = require("../controllers/users.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate, optionalAuth } = require("../middleware/auth");

router.param("id", validateObjectId);

router.get("/", controller.list); // public profiles only
router.get("/me", authenticate, controller.me); // "/me" routes must stay above "/:id"
router.get("/me/stats", authenticate, controller.stats);
router.get("/me/saved", authenticate, controller.saved);
router.put("/me", authenticate, controller.updateMe);
router.patch("/me", authenticate, controller.updateMe);
router.delete("/me", authenticate, controller.removeMe);
router.post("/:id/follow", authenticate, controller.follow);
router.delete("/:id/follow", authenticate, controller.unfollow);
router.get("/:id", optionalAuth, controller.getOne); // public profile; a token only adds isOwner and isFollowing

module.exports = router;
