import express from "express";
import { exportScreenings, listScreenings } from "../controllers/screeningController";

const router = express.Router({ mergeParams: true });

router.get("/", listScreenings);
router.get("/export", exportScreenings);

export default router;
