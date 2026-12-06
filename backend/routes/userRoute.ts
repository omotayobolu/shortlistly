import express from "express";
import { getUser } from "../controllers/userController";
import { authenticateToken } from "../middlewares/authMiddleware";
const router = express.Router();

router.get("/", authenticateToken, getUser);

export default router;
