export type StorageMode = "S3_R2" | "LOCAL_DISK";

export function isObjectStorageConfigured(): boolean {
  return Boolean(
    process.env.S3_BUCKET &&
      process.env.S3_ACCESS_KEY_ID &&
      process.env.S3_SECRET_ACCESS_KEY
  );
}

export function getStorageMode(): StorageMode {
  return isObjectStorageConfigured() ? "S3_R2" : "LOCAL_DISK";
}
