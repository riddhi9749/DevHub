const router = require("express").Router();
const controller = require("../controllers/auth.controller");
const { loginLimiter, registerLimiter } = require("../middleware/rateLimit");

router.post("/register", registerLimiter, controller.register);
router.post("/login", loginLimiter, controller.login);
router.post("/logout", controller.logout);

module.exports = router;
