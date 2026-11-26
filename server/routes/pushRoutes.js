import express from "express";
import { PushController } from "../controllers/pushController.js";

const router = express.Router();

router.get("/vapid-public-key", PushController.getPublicKey);
router.post("/subscribe", PushController.subscribe);
router.post("/unsubscribe", PushController.unsubscribe);
router.post("/test", PushController.sendTest);
router.get("/cron", PushController.runCron);

export default router;
