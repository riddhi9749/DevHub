const router = require("express").Router();
const controller = require("../controllers/projects.controller");
const validateObjectId = require("../utils/validateObjectId");

router.param("id", validateObjectId);

router.get("/", controller.list);
router.post("/", controller.create);
router.get("/:id", controller.getOne);
router.put("/:id", controller.update);
router.patch("/:id", controller.update);
router.delete("/:id", controller.remove);
router.post("/:id/like", controller.like);
router.delete("/:id/like", controller.unlike);

module.exports = router;
