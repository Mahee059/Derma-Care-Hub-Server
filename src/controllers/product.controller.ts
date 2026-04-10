
import { Request, Response } from "express";
import { db } from "../lib/prisma";
import { SkinType, SkinConcern } from "@prisma/client";
import fs from "fs";
import cloudinary from "../config/cloudinary.config";

interface AuthRequest extends Request {
  user?: any;
}

// GET ALL PRODUCTS (public)
export const getProducts = async (req: Request, res: Response) => {
  try {
    const { skinType, concerns, page = 1, limit = 12 } = req.query;
    const skip = (Number(page) - 1) * Number(limit);

    const where: any = {};

    if (skinType) {
      where.suitableSkinTypes = {
        some: { type: skinType as SkinType },
      };
    }

    if (concerns) {
      const concernArr = Array.isArray(concerns)
        ? concerns
        : [concerns];
      where.targetConcerns = {
        some: { concern: { in: concernArr as string[] } },
      };
    }

    const [products, total] = await Promise.all([
      db.product.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: "desc" },
        include: {
          suitableSkinTypes: true,
          targetConcerns: true,
        },
      }),
      db.product.count({ where }),
    ]);

    res.json({
      success: true,
      products,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        pages: Math.ceil(total / Number(limit)),
      },
    });
  } catch (error) {
    console.error("Get products error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET PRODUCT BY ID (public)
export const getProductById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const product = await db.product.findUnique({
      where: { id },
      include: { suitableSkinTypes: true, targetConcerns: true },
    });

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    res.json({ success: true, product });
  } catch (error) {
    console.error("Get product error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET RECOMMENDED PRODUCTS (user)
export const getRecommendedProducts = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ success: false, message: "Unauthorized" });

    const skinProfile = await db.skinProfile.findUnique({
      where: { userId },
      include: { SkinType: true, Concerns: true },
    });

    if (!skinProfile) return res.status(404).json({ success: false, message: "Skin profile not found" });

    const skinTypes = skinProfile.SkinType.map((s) => s.type);
    const concerns = skinProfile.Concerns.map((c) => c.concern);

    const products = await db.product.findMany({
      where: {
        suitableSkinTypes: { some: { type: { in: skinTypes } } },
        targetConcerns: { some: { concern: { in: concerns } } },
      },
      take: 6,
      orderBy: { sustainabilityScore: "desc" },
      include: { suitableSkinTypes: true, targetConcerns: true },
    });

    res.json({ success: true, products });
  } catch (error) {
    console.error("Get recommended products error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// CREATE PRODUCT (admin)
export const createProduct = async (req: Request, res: Response) => {
  try {
    const { name, brand, description, ingredients, price, sustainabilityScore, allergens, externalUrl, skinTypes, concerns } = req.body;

    let imageUrl = null;
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path);
      imageUrl = result.secure_url;
      fs.unlinkSync(req.file.path);
    }

    const product = await db.product.create({
      data: {
        name,
        brand,
        description,
        ingredients,
        price: Number(price),
        sustainabilityScore: Number(sustainabilityScore),
        allergens,
        imageUrl,
        externalUrl,
        suitableSkinTypes: { create: skinTypes.map((type: SkinType) => ({ type })) },
        targetConcerns: { create: concerns.map((concern: SkinConcern) => ({ concern })) },
      },
      include: { suitableSkinTypes: true, targetConcerns: true },
    });

    res.status(201).json({ success: true, product });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// UPDATE PRODUCT (admin)
export const updateProduct = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, brand, description, ingredients, price, sustainabilityScore, allergens, externalUrl, skinTypes, concerns } = req.body;

    let imageUrl;
    if (req.file) {
      const result = await cloudinary.uploader.upload(req.file.path);
      imageUrl = result.secure_url;
      fs.unlinkSync(req.file.path);
    }

    // Delete existing skin types & concerns
    await db.productSkinType.deleteMany({ where: { productId: id } });
    await db.productSkinConcern.deleteMany({ where: { productId: id } });

    const product = await db.product.update({
      where: { id },
      data: {
        name,
        brand,
        description,
        ingredients,
        price: Number(price),
        sustainabilityScore: Number(sustainabilityScore),
        allergens,
        ...(imageUrl && { imageUrl }),
        externalUrl,
        suitableSkinTypes: { create: skinTypes.map((type: SkinType) => ({ type })) },
        targetConcerns: { create: concerns.map((concern: SkinConcern) => ({ concern })) },
      },
      include: { suitableSkinTypes: true, targetConcerns: true },
    });

    res.json({ success: true, product });
  } catch (error) {
    console.error("Update product error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// DELETE PRODUCT (admin)
export const deleteProduct = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const product = await db.product.findUnique({ where: { id }, select: { imageUrl: true } });
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });

    // Delete image from Cloudinary
    if (product.imageUrl) {
      const segments = product.imageUrl.split("/");
      const filename = segments[segments.length - 1];
      const publicId = filename.split(".")[0];
      if (publicId) await cloudinary.uploader.destroy(publicId);
    }

    // Delete related records
    await db.productSkinType.deleteMany({ where: { productId: id } });
    await db.productSkinConcern.deleteMany({ where: { productId: id } });

    // Delete product
    await db.product.delete({ where: { id } });

    res.json({ success: true, message: "Product deleted successfully" });
  } catch (error) {
    console.error("Delete product error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};