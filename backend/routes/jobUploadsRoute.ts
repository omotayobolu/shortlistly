import express from "express";
import { addUploads, getBatch, retryBatch } from "../controllers/screeningController";
import { uploadCvs } from "../middlewares/cvUpload";

const router = express.Router({ mergeParams: true });

router.post("/", uploadCvs, addUploads);
router.get("/:batchId", getBatch);
router.post("/:batchId/retry", retryBatch);

export default router;
