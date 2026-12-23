const router = require("express").Router();
const controller = require("../controllers/notifications.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate } = require("../middleware/auth");

router.use(authenticate);
router.param("id", validateObjectId);

router.get("/", controller.list);
router.patch("/read-all", controller.readAll); // must stay above "/:id/read"
router.patch("/:id/read", controller.read);

module.exports = router;
