import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { CHECKIN_PHOTO_BUCKET, PHOTO_BUCKET } from "@replog/shared";
import { decryptPhotoBuffer, encryptPhotoBuffer, parsePhotoEncryptionKey } from "./photo-crypto";

export type StorageDriver = "s3" | "local";

export interface PresignedUploadOptions {
  contentType?: string;
  contentLength?: number;
  expiresInSeconds?: number;
}

export interface ObjectHeadInfo {
  contentLength: number;
  contentType?: string;
}

const SAFE_BUCKET_REGEX = /^[a-z0-9][a-z0-9._-]{0,62}$/i;

function resolveStorageDriver(raw: string | undefined): StorageDriver {
  const normalized = (raw ?? "s3").trim().toLowerCase();
  if (normalized === "local" || normalized === "fs" || normalized === "filesystem") {
    return "local";
  }
  return "s3";
}

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly driver: StorageDriver;
  private readonly localRootDir: string;
  private readonly client: S3Client | null;
  private readonly signingClient: S3Client | null;
  private readonly photoEncryptionKey: Buffer | null;

  constructor(private readonly config: ConfigService) {
    this.driver = resolveStorageDriver(this.config.get<string>("STORAGE_DRIVER"));
    this.photoEncryptionKey = parsePhotoEncryptionKey(this.config.get<string>("PHOTO_ENCRYPTION_KEY"));

    const configuredLocalDir = this.config.get<string>("LOCAL_STORAGE_DIR")?.trim();
    this.localRootDir = path.resolve(configuredLocalDir || path.join(process.cwd(), "data", "storage"));

    if (this.driver === "local") {
      this.client = null;
      this.signingClient = null;
      this.logger.log(`Using local filesystem storage driver at ${this.localRootDir}`);
      return;
    }

    const region = this.config.get<string>("S3_REGION") ?? "us-east-1";
    const endpoint = this.config.get<string>("S3_ENDPOINT")?.trim() || undefined;
    const publicEndpoint = this.config.get<string>("S3_PUBLIC_ENDPOINT")?.trim() || endpoint;
    const accessKeyId = this.config.get<string>("S3_ACCESS_KEY_ID") ?? "minioadmin";
    const secretAccessKey = this.config.get<string>("S3_SECRET_ACCESS_KEY") ?? "minioadmin";
    const forcePathStyleRaw = this.config.get<string>("S3_FORCE_PATH_STYLE");
    const forcePathStyle =
      forcePathStyleRaw !== undefined ? forcePathStyleRaw === "true" : Boolean(endpoint);

    const baseConfig: S3ClientConfig = {
      region,
      credentials: { accessKeyId, secretAccessKey },
      forcePathStyle,
    };

    this.client = new S3Client({
      ...baseConfig,
      ...(endpoint ? { endpoint } : {}),
    });

    this.signingClient =
      publicEndpoint && publicEndpoint !== endpoint
        ? new S3Client({ ...baseConfig, endpoint: publicEndpoint })
        : this.client;
  }

  async onModuleInit(): Promise<void> {
    if (this.driver === "s3" && this.config.get<string>("S3_AUTO_CREATE_BUCKETS") === "false") {
      return;
    }

    const buckets = [this.getProgressPhotosBucket(), this.getCheckinPhotosBucket()];
    for (const bucket of buckets) {
      await this.ensureBucketWithRetry(bucket);
    }
  }

  private async ensureBucketWithRetry(bucket: string, attempts = 3): Promise<void> {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.ensureBucket(bucket);
        return;
      } catch (err) {
        if (attempt === attempts) {
          this.logger.warn(
            `Could not verify/create storage bucket "${bucket}" after ${attempts} attempts: ${err instanceof Error ? err.message : String(err)}`,
          );
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
      }
    }
  }

  getStorageDriver(): StorageDriver {
    return this.driver;
  }

  isLocalDriver(): boolean {
    return this.driver === "local";
  }

  getProgressPhotosBucket(): string {
    return this.config.get<string>("S3_BUCKET_PROGRESS_PHOTOS")?.trim() || PHOTO_BUCKET;
  }

  getCheckinPhotosBucket(): string {
    return this.config.get<string>("S3_BUCKET_CHECKIN_PHOTOS")?.trim() || CHECKIN_PHOTO_BUCKET;
  }

  isPhotoEncryptionEnabled(): boolean {
    return this.photoEncryptionKey !== null;
  }

  /**
   * True when photo uploads and downloads must flow through authenticated NestJS API routes
   * rather than direct S3/MinIO presigned URLs (required for both local filesystem storage
   * and server-side AES-256-GCM encryption).
   */
  usesDirectApiProxy(): boolean {
    return this.driver === "local" || this.photoEncryptionKey !== null;
  }

  private isPhotoBucket(bucket: string): boolean {
    return bucket === this.getProgressPhotosBucket() || bucket === this.getCheckinPhotosBucket();
  }

  private requireS3Client(): S3Client {
    if (!this.client) {
      throw new Error("S3 client is unavailable when STORAGE_DRIVER=local");
    }
    return this.client;
  }

  private requireS3SigningClient(): S3Client {
    if (!this.signingClient) {
      throw new Error("Presigned S3 URLs are unavailable when STORAGE_DRIVER=local; use API proxy endpoints instead");
    }
    return this.signingClient;
  }

  private resolveLocalBucketDir(bucket: string): string {
    if (!SAFE_BUCKET_REGEX.test(bucket)) {
      throw new Error(`Invalid storage bucket name: "${bucket}"`);
    }
    const bucketDir = path.resolve(this.localRootDir, bucket);
    const expectedPrefix = this.localRootDir.endsWith(path.sep)
      ? this.localRootDir
      : `${this.localRootDir}${path.sep}`;
    if (!bucketDir.startsWith(expectedPrefix)) {
      throw new Error(`Storage bucket path escapes root directory: "${bucket}"`);
    }
    return bucketDir;
  }

  private resolveLocalObjectPath(bucket: string, key: string): string {
    const bucketDir = this.resolveLocalBucketDir(bucket);
    const cleanedKey = key.replace(/^\/+/, "");
    if (!cleanedKey || cleanedKey.includes("\0") || cleanedKey.includes("\\")) {
      throw new Error(`Invalid storage object key: "${key}"`);
    }
    const segments = cleanedKey.split("/");
    if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
      throw new Error(`Unsafe storage object key: "${key}"`);
    }
    const resolved = path.resolve(bucketDir, ...segments);
    const expectedPrefix = bucketDir.endsWith(path.sep) ? bucketDir : `${bucketDir}${path.sep}`;
    if (!resolved.startsWith(expectedPrefix)) {
      throw new Error(`Storage object path escapes bucket directory: "${key}"`);
    }
    return resolved;
  }

  async ensureBucket(bucket: string): Promise<void> {
    if (this.driver === "local") {
      const bucketDir = this.resolveLocalBucketDir(bucket);
      await mkdir(bucketDir, { recursive: true, mode: 0o750 });
      return;
    }

    const s3 = this.requireS3Client();
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      try {
        await s3.send(new CreateBucketCommand({ Bucket: bucket }));
        this.logger.log(`Created S3 bucket "${bucket}"`);
      } catch (err) {
        const name = (err as { name?: string })?.name ?? "";
        if (name !== "BucketAlreadyOwnedByYou" && name !== "BucketAlreadyExists") {
          throw err;
        }
      }
    }
  }

  async createPresignedUploadUrl(
    bucket: string,
    key: string,
    options: PresignedUploadOptions = {},
  ): Promise<{ url: string; expiresIn: number }> {
    const signingClient = this.requireS3SigningClient();
    const expiresIn = options.expiresInSeconds ?? 600;
    const command = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: options.contentType ?? "image/jpeg",
      ...(options.contentLength !== undefined ? { ContentLength: options.contentLength } : {}),
    });
    const url = await getSignedUrl(signingClient, command, { expiresIn });
    return { url, expiresIn };
  }

  async createPresignedDownloadUrl(bucket: string, key: string, expiresInSeconds = 600): Promise<string> {
    const signingClient = this.requireS3SigningClient();
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(signingClient, command, { expiresIn: expiresInSeconds });
  }

  async createPresignedDownloadUrls(
    bucket: string,
    keys: readonly string[],
    expiresInSeconds = 600,
  ): Promise<Map<string, string>> {
    const unique = [...new Set(keys.filter(Boolean))];
    const entries = await Promise.all(
      unique.map(async (key) => [key, await this.createPresignedDownloadUrl(bucket, key, expiresInSeconds)] as const),
    );
    return new Map(entries);
  }

  async headObject(bucket: string, key: string): Promise<ObjectHeadInfo | null> {
    if (this.driver === "local") {
      const filePath = this.resolveLocalObjectPath(bucket, key);
      try {
        const info = await stat(filePath);
        if (!info.isFile()) return null;
        return {
          contentLength: info.size,
          contentType:
            this.photoEncryptionKey !== null && this.isPhotoBucket(bucket)
              ? "application/octet-stream"
              : "image/jpeg",
        };
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
          return null;
        }
        throw err;
      }
    }

    const s3 = this.requireS3Client();
    try {
      const result = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return {
        contentLength: result.ContentLength ?? 0,
        contentType: result.ContentType,
      };
    } catch (err) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === "NotFound" || code === "NoSuchKey" || status === 404) {
        return null;
      }
      throw err;
    }
  }

  async uploadObject(bucket: string, key: string, body: Buffer | Uint8Array, contentType = "image/jpeg"): Promise<void> {
    const rawBuffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
    const shouldEncrypt = this.photoEncryptionKey !== null && this.isPhotoBucket(bucket);
    const payload = shouldEncrypt
      ? encryptPhotoBuffer(rawBuffer, this.photoEncryptionKey, `${bucket}/${key}`)
      : rawBuffer;
    const storedContentType = shouldEncrypt ? "application/octet-stream" : contentType;

    if (this.driver === "local") {
      const filePath = this.resolveLocalObjectPath(bucket, key);
      const dir = path.dirname(filePath);
      await mkdir(dir, { recursive: true, mode: 0o750 });
      const tmpPath = `${filePath}.tmp.${randomBytes(6).toString("hex")}`;
      try {
        await writeFile(tmpPath, payload, { mode: 0o640 });
        await rename(tmpPath, filePath);
      } catch (err) {
        await rm(tmpPath, { force: true }).catch(() => undefined);
        throw err;
      }
      return;
    }

    const s3 = this.requireS3Client();
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: payload,
        ContentType: storedContentType,
      }),
    );
  }

  async downloadRawObject(bucket: string, key: string): Promise<Buffer | null> {
    if (this.driver === "local") {
      const filePath = this.resolveLocalObjectPath(bucket, key);
      try {
        return await readFile(filePath);
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
          return null;
        }
        throw err;
      }
    }

    const s3 = this.requireS3Client();
    try {
      const response = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      if (!response.Body) return null;
      const bytes = await response.Body.transformToByteArray();
      return Buffer.from(bytes);
    } catch (err) {
      const code = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
      const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
      if (code === "NotFound" || code === "NoSuchKey" || status === 404) return null;
      throw err;
    }
  }

  async downloadObject(bucket: string, key: string): Promise<Buffer | null> {
    const raw = await this.downloadRawObject(bucket, key);
    if (!raw) return null;
    if (this.isPhotoBucket(bucket)) {
      return decryptPhotoBuffer(raw, this.photoEncryptionKey, `${bucket}/${key}`);
    }
    return raw;
  }

  async deleteObject(bucket: string, key: string): Promise<void> {
    if (this.driver === "local") {
      const filePath = this.resolveLocalObjectPath(bucket, key);
      await rm(filePath, { force: true });
      return;
    }

    const s3 = this.requireS3Client();
    await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  }

  async deleteObjects(bucket: string, keys: readonly string[]): Promise<void> {
    const unique = [...new Set(keys.filter(Boolean))];
    if (this.driver === "local") {
      for (const key of unique) {
        await this.deleteObject(bucket, key);
      }
      return;
    }

    const s3 = this.requireS3Client();
    for (let i = 0; i < unique.length; i += 1000) {
      const chunk = unique.slice(i, i + 1000);
      await s3.send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: { Objects: chunk.map((Key) => ({ Key })), Quiet: true },
        }),
      );
    }
  }

  async deleteUserPrefix(bucket: string, userId: string): Promise<void> {
    if (this.driver === "local") {
      if (!userId || userId.includes("/") || userId.includes("\\") || userId === "." || userId === ".." || userId.includes("\0")) {
        throw new Error(`Invalid user prefix: "${userId}"`);
      }
      const bucketDir = this.resolveLocalBucketDir(bucket);
      const userDir = path.resolve(bucketDir, userId);
      const expectedPrefix = bucketDir.endsWith(path.sep) ? bucketDir : `${bucketDir}${path.sep}`;
      if (!userDir.startsWith(expectedPrefix)) {
        throw new Error(`User prefix escapes bucket directory: "${userId}"`);
      }
      await rm(userDir, { recursive: true, force: true });
      return;
    }

    const s3 = this.requireS3Client();
    const prefix = `${userId}/`;
    let continuationToken: string | undefined;

    for (;;) {
      let response;
      try {
        response = await s3.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix,
            MaxKeys: 1000,
            ContinuationToken: continuationToken,
          }),
        );
      } catch (err) {
        const name = (err as { name?: string; $metadata?: { httpStatusCode?: number } })?.name;
        const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
        if (name === "NoSuchBucket" || status === 404) return;
        throw err;
      }

      const keys = (response.Contents ?? [])
        .map((obj) => obj.Key)
        .filter((key): key is string => Boolean(key));

      if (keys.length > 0) {
        await this.deleteObjects(bucket, keys);
      }

      if (!response.IsTruncated || !response.NextContinuationToken) return;
      continuationToken = response.NextContinuationToken;
    }
  }
}
