import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { StorageService } from "./storage.service";

function makeConfig(values: Record<string, string | undefined>): ConfigService {
  return {
    get: <T = string>(key: string): T | undefined => values[key] as T | undefined,
  } as unknown as ConfigService;
}

describe("StorageService (local filesystem driver)", () => {
  let rootDir: string;

  beforeEach(async () => {
    rootDir = await mkdtemp(path.join(tmpdir(), "replog-storage-test-"));
  });

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true });
  });

  it("stores, heads, downloads, and deletes plaintext objects on disk", async () => {
    const service = new StorageService(
      makeConfig({
        STORAGE_DRIVER: "local",
        LOCAL_STORAGE_DIR: rootDir,
      }),
    );

    expect(service.getStorageDriver()).toBe("local");
    expect(service.isLocalDriver()).toBe(true);
    expect(service.isPhotoEncryptionEnabled()).toBe(false);
    expect(service.usesDirectApiProxy()).toBe(true);

    await service.onModuleInit();

    const bucket = service.getProgressPhotosBucket();
    const key = "user-1/photo-1.jpg";
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);

    expect(await service.headObject(bucket, key)).toBeNull();
    expect(await service.downloadObject(bucket, key)).toBeNull();

    await service.uploadObject(bucket, key, jpeg, "image/jpeg");

    const head = await service.headObject(bucket, key);
    expect(head).toEqual({ contentLength: jpeg.length, contentType: "image/jpeg" });

    const downloaded = await service.downloadObject(bucket, key);
    expect(downloaded).toEqual(jpeg);

    await service.deleteObject(bucket, key);
    expect(await service.headObject(bucket, key)).toBeNull();
  });

  it("encrypts photo buckets at rest with AES-256-GCM when PHOTO_ENCRYPTION_KEY is set", async () => {
    const encryptionKey = randomBytes(32).toString("base64");
    const service = new StorageService(
      makeConfig({
        STORAGE_DRIVER: "local",
        LOCAL_STORAGE_DIR: rootDir,
        PHOTO_ENCRYPTION_KEY: encryptionKey,
      }),
    );

    expect(service.isPhotoEncryptionEnabled()).toBe(true);
    expect(service.usesDirectApiProxy()).toBe(true);

    const bucket = service.getProgressPhotosBucket();
    const key = "user-enc/photo-1.jpg";
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x11, 0x22, 0x33, 0x44, 0xff, 0xd9]);

    await service.uploadObject(bucket, key, jpeg, "image/jpeg");

    const onDisk = await readFile(path.join(rootDir, bucket, "user-enc", "photo-1.jpg"));
    expect(onDisk.equals(jpeg)).toBe(false);
    expect(onDisk.length).toBeGreaterThan(jpeg.length);

    const decrypted = await service.downloadObject(bucket, key);
    expect(decrypted).toEqual(jpeg);
  });

  it("deletes all files under a user prefix without affecting other users", async () => {
    const service = new StorageService(
      makeConfig({
        STORAGE_DRIVER: "local",
        LOCAL_STORAGE_DIR: rootDir,
      }),
    );

    const bucket = service.getCheckinPhotosBucket();
    const body = Buffer.from("sample-photo");

    await service.uploadObject(bucket, "user-a/1.jpg", body);
    await service.uploadObject(bucket, "user-a/2.jpg", body);
    await service.uploadObject(bucket, "user-b/1.jpg", body);

    await service.deleteUserPrefix(bucket, "user-a");

    expect(await service.headObject(bucket, "user-a/1.jpg")).toBeNull();
    expect(await service.headObject(bucket, "user-a/2.jpg")).toBeNull();
    expect(await service.headObject(bucket, "user-b/1.jpg")).not.toBeNull();
  });

  it("rejects path traversal attempts and presigned URL requests in local mode", async () => {
    const service = new StorageService(
      makeConfig({
        STORAGE_DRIVER: "local",
        LOCAL_STORAGE_DIR: rootDir,
      }),
    );

    await expect(service.uploadObject("progress-photos", "../escape.jpg", Buffer.from("x"))).rejects.toThrow();
    await expect(service.downloadObject("../etc", "passwd")).rejects.toThrow();
    await expect(service.deleteUserPrefix("progress-photos", "..")).rejects.toThrow();
    await expect(service.createPresignedUploadUrl("progress-photos", "u/a.jpg")).rejects.toThrow();
    await expect(service.createPresignedDownloadUrl("progress-photos", "u/a.jpg")).rejects.toThrow();
  });

  it("defaults to s3 driver and preserves existing proxy behavior", () => {
    const s3Plain = new StorageService(makeConfig({}));
    expect(s3Plain.getStorageDriver()).toBe("s3");
    expect(s3Plain.isLocalDriver()).toBe(false);
    expect(s3Plain.usesDirectApiProxy()).toBe(false);

    const s3Encrypted = new StorageService(
      makeConfig({
        PHOTO_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      }),
    );
    expect(s3Encrypted.getStorageDriver()).toBe("s3");
    expect(s3Encrypted.usesDirectApiProxy()).toBe(true);
  });
});
