const router = require("express").Router();
const controller = require("../controllers/users.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate } = require("../middleware/auth");

router.param("id", validateObjectId);

router.get("/", controller.list); // public profiles only
router.get("/me", authenticate, controller.me); // must stay above "/:id"
router.put("/me", authenticate, controller.updateMe);
router.patch("/me", authenticate, controller.updateMe);
router.delete("/me", authenticate, controller.removeMe);
router.get("/:id", controller.getOne); // public profile only

module.exports = router;
