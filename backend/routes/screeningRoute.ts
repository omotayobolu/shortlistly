import express from "express";
import { createScreening, updateStatus, viewCv } from "../controllers/screeningController";
import { uploadCvs } from "../middlewares/cvUpload";

const router = express.Router();

router.post("/", uploadCvs, createScreening);
router.patch("/:id/status", updateStatus);
router.get("/:id/cv", viewCv);

export default router;
