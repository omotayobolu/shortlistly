import express from "express";
const router = express.Router();
import {
  getJob,
  createJob,
  deleteJob,
  getJobsByRecruiter,
  updateJobStatus,
} from "../controllers/jobsController";

router
  .post("/create-job", createJob)
  .get("/get-jobs/:recruiterId", getJobsByRecruiter)
  .get("/get-job/:id", getJob)
  .patch("/update-job-status/:id", updateJobStatus)
  .delete("/delete-job/:id", deleteJob);

export default router;
