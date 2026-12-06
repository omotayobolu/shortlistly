import express from "express";
const router = express.Router();
import userRoute from "./userRoute";
import recruiterRoute from "./recruiterRoute";
import jobsRoute from "./jobsRoute";
import screeningRoute from "./screeningRoute";
import jobUploadsRoute from "./jobUploadsRoute";
import jobScreeningsRoute from "./jobScreeningsRoute";
import { authenticateToken } from "../middlewares/authMiddleware";
import authRoute from "../routes/authRoute";

router.use("/api/v1/auth", authRoute);
router.use("/api/v1/user", authenticateToken, userRoute);
router.use("/api/v1/recruiter", authenticateToken, recruiterRoute);
router.use("/api/v1/screenings", authenticateToken, screeningRoute);
router.use("/api/v1/jobs/:jobId/uploads", authenticateToken, jobUploadsRoute);
router.use("/api/v1/jobs/:jobId/screenings", authenticateToken, jobScreeningsRoute);
router.use("/api/v1/jobs", authenticateToken, jobsRoute);

export default router;
