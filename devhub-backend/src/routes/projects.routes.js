const router = require("express").Router();
const controller = require("../controllers/projects.controller");

router.get("/", controller.list);
router.post("/", controller.create);
router.post("/:id/like", controller.like);
router.delete("/:id/like", controller.unlike);

module.exports = router;