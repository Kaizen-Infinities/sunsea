// src/middleware/normalizeImageBody.middleware.ts
import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";
import { saveFile } from "../services/storage";

export const normalizeImageBody = async (req: Request, res: Response, next: NextFunction) => {
    if (!req.file) {
        return next(new ApiError(400, "Image file is required"));
    }

    try {
        const saved = await saveFile({
            buffer: req.file.buffer,
            originalName: `product_${Date.now()}_${req.file.originalname}`,
            mimetype: req.file.mimetype,
            folder: "products",
        });
        req.body.imageUrl = saved.url;

        if (req.body.isPrimary !== undefined) {
            req.body.isPrimary = req.body.isPrimary === "true" || req.body.isPrimary === true;
        }

        next();
    } catch (err: any) {
        next(err);
    }
};

export const normalizeImageBodyOptional = async (req: Request, res: Response, next: NextFunction) => {
    if (req.file) {
        try {
            const saved = await saveFile({
                buffer: req.file.buffer,
                originalName: `product_${Date.now()}_${req.file.originalname}`,
                mimetype: req.file.mimetype,
                folder: "products",
            });
            req.body.imageUrl = saved.url;
        } catch (err: any) {
            return next(err);
        }
    }

    if (req.body.isPrimary !== undefined) {
        req.body.isPrimary = req.body.isPrimary === "true" || req.body.isPrimary === true;
    }

    next();
};
