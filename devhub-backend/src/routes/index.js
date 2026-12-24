// One place that lists every part of the API.
const router = require("express").Router();

router.use("/health", require("./health.routes"));
router.use("/auth", require("./auth.routes"));
router.use("/projects", require("./projects.routes"));
router.use("/users", require("./users.routes"));
router.use("/messages", require("./messages.routes"));
router.use("/notifications", require("./notifications.routes"));
router.use("/ai", require("./ai.routes"));

module.exports = router;
