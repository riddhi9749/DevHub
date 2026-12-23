const router = require("express").Router();
const controller = require("../controllers/messages.controller");
const validateObjectId = require("../utils/validateObjectId");
const { authenticate } = require("../middleware/auth");
const { messageLimiter } = require("../middleware/rateLimit");

router.use(authenticate); // every messaging route needs a logged-in user
router.param("conversationId", validateObjectId);

router.post("/conversation", controller.start); // fixed paths must stay above "/:conversationId"
router.get("/conversations", controller.list);
router.get("/:conversationId", controller.getMessages);
router.post("/:conversationId", messageLimiter, controller.send);
router.patch("/:conversationId/read", controller.read);

module.exports = router;
