import express from "express";
import { authMiddleware, authorize } from "../middlewares/auth.middleware";
import { upload } from "../middlewares/file-uploader.middlwares";
import {
  getProducts,
  getProductById,
  getRecommendedProducts,
  createProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/product.controller";

const router = express.Router();

// Public routes
router.get("/", getProducts);
router.get("/recommended", authMiddleware, getRecommendedProducts);
router.get("/:id", getProductById);

// Admin routes
router.use(authMiddleware);
router.use((req, res, next) => {
  authorize("ADMIN")(req, res, next).catch(next);
});

router.post("/", upload.single("image"), createProduct);
router.put("/:id", upload.single("image"), updateProduct);
router.delete("/:id", deleteProduct);

export default router;