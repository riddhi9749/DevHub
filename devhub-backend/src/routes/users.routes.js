const router = require("express").Router();
const controller = require("../controllers/users.controller");
const validateObjectId = require("../utils/validateObjectId");

router.param("id", validateObjectId);

router.get("/", controller.list);
router.post("/", controller.create);
router.get("/me", controller.me); // must stay above "/:id"
router.get("/:id", controller.getOne);
router.put("/:id", controller.update);
router.patch("/:id", controller.update);
router.delete("/:id", controller.remove);

module.exports = router;
