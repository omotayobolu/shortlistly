import express from "express";
import { createRecruiterProfile } from "../controllers/recruiterController";
const router = express.Router();

router.post("/create-profile", createRecruiterProfile);

export default router;
