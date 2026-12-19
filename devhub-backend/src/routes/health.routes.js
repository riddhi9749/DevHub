// Routes only connect a URL + method to a controller function.
const router = require("express").Router();
const controller = require("../controllers/health.controller");

router.get("/", controller.check);

module.exports = router;
