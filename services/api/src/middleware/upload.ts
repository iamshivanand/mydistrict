import { FastifyRequest } from "fastify";
import crypto from "crypto";
import path from "path";
import fs from "fs";
import { pipeline } from "stream/promises";

const ALLOWED_MIME_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const kycDir = path.join(process.cwd(), "uploads", "kyc");
const publicDir = path.join(process.cwd(), "uploads", "public");
fs.mkdirSync(kycDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

export interface UploadedFile {
  filename: string;
}

function hasValidMagicBytes(filePath: string, ext: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;
    if (ext === ".jpg") return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (ext === ".png") return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (ext === ".pdf") return buf.slice(0, 4).toString("ascii") === "%PDF";
    if (ext === ".webp") {
      return (
        bytesRead >= 12 &&
        buf.slice(0, 4).toString("ascii") === "RIFF" &&
        buf.slice(8, 12).toString("ascii") === "WEBP"
      );
    }
    return false;
  } catch {
    return false;
  }
}

export async function parseMultipartForm(
  req: FastifyRequest,
  bucket: "kyc" | "public" = "kyc"
): Promise<{
  fields: Record<string, string | string[]>;
  files: Record<string, UploadedFile[]>;
}> {
  const fields: Record<string, string | string[]> = {};
  const files: Record<string, UploadedFile[]> = {};

  if (!req.isMultipart()) {
    return {
      fields: ((req.body ?? {}) as Record<string, string | string[]>),
      files,
    };
  }

  const targetDir = bucket === "public" ? publicDir : kycDir;

  for await (const part of req.parts()) {
    if (part.type === "file") {
      const ext = ALLOWED_MIME_EXT[part.mimetype];
      if (!ext) {
        part.file.resume();
        throw new Error("Only JPEG, PNG, WebP images or PDF files are allowed");
      }
      const safe = `${Date.now()}-${crypto.randomUUID()}${ext}`;
      const fullPath = path.join(targetDir, safe);
      await pipeline(part.file, fs.createWriteStream(fullPath));
      if (part.file.truncated) {
        fs.unlink(fullPath, () => {});
        throw new Error("File size exceeds 5MB limit");
      }
      if (!hasValidMagicBytes(fullPath, ext)) {
        fs.unlink(fullPath, () => {});
        throw new Error("Uploaded file content does not match its declared file type");
      }
      if (!files[part.fieldname]) files[part.fieldname] = [];
      files[part.fieldname].push({ filename: safe });
    } else {
      const val = String(part.value ?? "");
      const existing = fields[part.fieldname];
      if (existing === undefined) {
        fields[part.fieldname] = val;
      } else if (Array.isArray(existing)) {
        existing.push(val);
      } else {
        fields[part.fieldname] = [existing, val];
      }
    }
  }

  return { fields, files };
}

export function publicFileUrl(filename: string) {
  return `/uploads/public/${filename}`;
}

export function kycFileUrl(filename: string) {
  return `/api/v1/files/kyc/${filename}`;
}
