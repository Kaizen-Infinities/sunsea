import multer from "multer";
import { Request } from "express";

// All uploads are buffered in memory and then persisted through the storage
// service (src/services/storage), which writes to UPLOAD_DIR or ImageKit.
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const INVOICE_TYPES = [...IMAGE_TYPES, "application/pdf"];

function imageFilter(_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
    if (!IMAGE_TYPES.includes(file.mimetype)) {
        return cb(new Error("Only JPG, PNG, or WEBP images are allowed."));
    }
    cb(null, true);
}

function invoiceFileFilter(_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) {
    if (!INVOICE_TYPES.includes(file.mimetype)) {
        return cb(new Error("Only JPG, PNG, WEBP images, or PDF files are allowed."));
    }
    cb(null, true);
}

export const uploadProductImage = multer({
    storage: multer.memoryStorage(),
    fileFilter: imageFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});

export const uploadEmployeePhoto = multer({
    storage: multer.memoryStorage(),
    fileFilter: imageFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});

export const uploadInvoiceImage = multer({
    storage: multer.memoryStorage(),
    fileFilter: invoiceFileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});

export const uploadChequePhoto = multer({
    storage: multer.memoryStorage(),
    fileFilter: imageFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});
