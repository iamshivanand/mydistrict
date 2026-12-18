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

const ALLOWED_AUDIO_EXT: Record<string, string> = {
  "audio/webm": ".webm",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/aac": ".m4a",
  "audio/mpeg": ".mp3",
  "audio/ogg": ".ogg",
  "audio/wav": ".wav",
  "audio/wave": ".wav",
};

function hasValidAudioHeader(filePath: string, ext: string): boolean {
  try {
    const fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;
    if (ext === ".webm") return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    if (ext === ".ogg") return buf.slice(0, 4).toString("ascii") === "OggS";
    if (ext === ".wav") return buf.slice(0, 4).toString("ascii") === "RIFF" && bytesRead >= 12 && buf.slice(8, 12).toString("ascii") === "WAVE";
    if (ext === ".m4a") return bytesRead >= 8 && buf.slice(4, 8).toString("ascii") === "ftyp";
    if (ext === ".mp3") return buf.slice(0, 3).toString("ascii") === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
    return false;
  } catch {
    return false;
  }
}

export async function parseAudioUpload(req: FastifyRequest): Promise<{
  fields: Record<string, string>;
  audioFilename: string;
}> {
  if (!req.isMultipart()) {
    throw new Error("Multipart form-data required for voice note");
  }
  const fields: Record<string, string> = {};
  let audioFilename = "";

  for await (const part of req.parts()) {
    if (part.type === "file") {
      const baseMime = (part.mimetype || "").split(";")[0].trim().toLowerCase();
      const ext = ALLOWED_AUDIO_EXT[baseMime];
      if (!ext) {
        part.file.resume();
        throw new Error("Unsupported audio format. Use WebM, M4A, MP3, OGG, or WAV.");
      }
      const safe = `voice-${Date.now()}-${crypto.randomUUID()}${ext}`;
      const fullPath = path.join(publicDir, safe);
      await pipeline(part.file, fs.createWriteStream(fullPath));
      const stat = fs.statSync(fullPath);
      if (part.file.truncated || stat.size > 2 * 1024 * 1024) {
        fs.unlink(fullPath, () => {});
        throw new Error("Voice note exceeds 2MB size limit");
      }
      if (!hasValidAudioHeader(fullPath, ext)) {
        fs.unlink(fullPath, () => {});
        throw new Error("Voice note file header does not match declared audio type");
      }
      audioFilename = safe;
    } else {
      fields[part.fieldname] = String(part.value ?? "");
    }
  }

  if (!audioFilename) {
    throw new Error("Missing audio file");
  }
  return { fields, audioFilename };
}
