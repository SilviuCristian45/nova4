import { Injectable } from "@nestjs/common";
import * as nodeCrypto from "node:crypto";
import { randomBytes, timingSafeEqual } from "node:crypto";
import * as bcrypt from "bcryptjs";
import { argon2id as wasmArgon2id } from "hash-wasm";

type Argon2Parameters = {
  message: string | Buffer;
  nonce: Buffer;
  memory: number;
  passes: number;
  parallelism: number;
  tagLength: number;
};

type NodeArgon2Fn = (
  algorithm: "argon2id" | "argon2i" | "argon2d",
  parameters: Argon2Parameters,
  callback: (err: Error | null, derivedKey: Buffer) => void,
) => void;

function getArgon2Fn(): NodeArgon2Fn | undefined {
  const fn = (nodeCrypto as unknown as { argon2?: NodeArgon2Fn }).argon2;
  return typeof fn === "function" ? fn : undefined;
}

async function argon2Async(parameters: Argon2Parameters): Promise<Buffer> {
  const fn = getArgon2Fn();
  if (fn) {
    return new Promise<Buffer>((resolve, reject) => {
      fn("argon2id", parameters, (err, derived) => (err ? reject(err) : resolve(derived)));
    });
  }
  // Fallback for Node.js <24 (e.g. Node 22 on Ubuntu 20.04 VPS): verify migrated Docker
  // Argon2id hashes via pure WASM without native compilation or glibc mismatches.
  const derived = await wasmArgon2id({
    password: parameters.message,
    salt: parameters.nonce,
    parallelism: parameters.parallelism,
    iterations: parameters.passes,
    memorySize: parameters.memory,
    hashLength: parameters.tagLength,
    outputType: "binary",
  });
  return Buffer.from(derived);
}

function scryptAsync(
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    nodeCrypto.scrypt(password, salt, keylen, options, (err, derived) =>
      err ? reject(err) : resolve(derived),
    );
  });
}

// OWASP-aligned Argon2id defaults (64 MiB memory, 3 passes, 1 lane, 32-byte tag).
const ARGON2_PARAMS = {
  memory: 65536,
  passes: 3,
  parallelism: 1,
  tagLength: 32,
} as const;

// OWASP-aligned scrypt fallback for Node.js 22 hosts where crypto.argon2 is unavailable
// (N=16384, r=8, p=1 => 16 MiB memory, well suited for 1 GB RAM VPS hosts).
const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 32,
  maxmem: 64 * 1024 * 1024,
} as const;

const BCRYPT_PREFIX = /^\$2[aby]\$/;

function toUnpaddedBase64(buf: Buffer): string {
  return buf.toString("base64").replace(/=+$/, "");
}

function fromUnpaddedBase64(value: string): Buffer {
  const padLen = (4 - (value.length % 4)) % 4;
  return Buffer.from(value + "=".repeat(padLen), "base64");
}

@Injectable()
export class PasswordService {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(16);

    if (getArgon2Fn()) {
      const derived = await argon2Async({
        message: password,
        nonce: salt,
        memory: ARGON2_PARAMS.memory,
        passes: ARGON2_PARAMS.passes,
        parallelism: ARGON2_PARAMS.parallelism,
        tagLength: ARGON2_PARAMS.tagLength,
      });

      return [
        "",
        "argon2id",
        "v=19",
        `m=${ARGON2_PARAMS.memory},t=${ARGON2_PARAMS.passes},p=${ARGON2_PARAMS.parallelism}`,
        toUnpaddedBase64(salt),
        toUnpaddedBase64(derived),
      ].join("$");
    }

    const derived = await scryptAsync(password, salt, SCRYPT_PARAMS.keylen, {
      N: SCRYPT_PARAMS.N,
      r: SCRYPT_PARAMS.r,
      p: SCRYPT_PARAMS.p,
      maxmem: SCRYPT_PARAMS.maxmem,
    });

    return [
      "",
      "scrypt",
      `N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p}`,
      toUnpaddedBase64(salt),
      toUnpaddedBase64(derived),
    ].join("$");
  }

  async verify(password: string, storedHash: string): Promise<{ valid: boolean; needsRehash: boolean }> {
    if (!storedHash || typeof storedHash !== "string") {
      return { valid: false, needsRehash: false };
    }

    if (storedHash.startsWith("$argon2id$")) {
      return this.verifyArgon2id(password, storedHash);
    }

    if (storedHash.startsWith("$scrypt$")) {
      return this.verifyScrypt(password, storedHash);
    }

    // Legacy Supabase auth.users.encrypted_password hashes use bcrypt ($2a$/$2b$/$2y$).
    // Verify transparently and signal the caller to re-hash on successful login.
    if (BCRYPT_PREFIX.test(storedHash)) {
      const normalized = storedHash.startsWith("$2y$") ? `$2b$${storedHash.slice(4)}` : storedHash;
      const valid = await bcrypt.compare(password, normalized);
      return { valid, needsRehash: valid };
    }

    return { valid: false, needsRehash: false };
  }

  private async verifyScrypt(
    password: string,
    storedHash: string,
  ): Promise<{ valid: boolean; needsRehash: boolean }> {
    const parts = storedHash.split("$");
    // Expected: ["", "scrypt", "N=...,r=...,p=...", "<salt>", "<hash>"]
    if (parts.length !== 5 || parts[1] !== "scrypt") {
      return { valid: false, needsRehash: false };
    }

    const paramsMap = new Map<string, number>();
    for (const pair of parts[2].split(",")) {
      const [key, raw] = pair.split("=");
      const num = Number(raw);
      if (!key || !Number.isInteger(num) || num <= 0) {
        return { valid: false, needsRehash: false };
      }
      paramsMap.set(key, num);
    }

    const N = paramsMap.get("N");
    const r = paramsMap.get("r");
    const p = paramsMap.get("p");
    if (!N || !r || !p) {
      return { valid: false, needsRehash: false };
    }

    const salt = fromUnpaddedBase64(parts[3]);
    const expected = fromUnpaddedBase64(parts[4]);
    if (salt.length < 8 || expected.length < 16) {
      return { valid: false, needsRehash: false };
    }

    const derived = await scryptAsync(password, salt, expected.length, {
      N,
      r,
      p,
      maxmem: Math.max(SCRYPT_PARAMS.maxmem, 256 * N * r),
    });

    const valid = derived.length === expected.length && timingSafeEqual(derived, expected);
    const needsRehash =
      valid &&
      (Boolean(getArgon2Fn()) ||
        N < SCRYPT_PARAMS.N ||
        r < SCRYPT_PARAMS.r ||
        p !== SCRYPT_PARAMS.p ||
        expected.length !== SCRYPT_PARAMS.keylen);

    return { valid, needsRehash };
  }

  private async verifyArgon2id(
    password: string,
    storedHash: string,
  ): Promise<{ valid: boolean; needsRehash: boolean }> {
    const parts = storedHash.split("$");
    // Expected: ["", "argon2id", "v=19", "m=...,t=...,p=...", "<salt>", "<hash>"]
    if (parts.length !== 6 || parts[1] !== "argon2id") {
      return { valid: false, needsRehash: false };
    }

    const paramsMap = new Map<string, number>();
    for (const pair of parts[3].split(",")) {
      const [key, raw] = pair.split("=");
      const num = Number(raw);
      if (!key || !Number.isInteger(num) || num <= 0) {
        return { valid: false, needsRehash: false };
      }
      paramsMap.set(key, num);
    }

    const memory = paramsMap.get("m");
    const passes = paramsMap.get("t");
    const parallelism = paramsMap.get("p");
    if (!memory || !passes || !parallelism) {
      return { valid: false, needsRehash: false };
    }

    const salt = fromUnpaddedBase64(parts[4]);
    const expected = fromUnpaddedBase64(parts[5]);
    if (salt.length < 8 || expected.length < 16) {
      return { valid: false, needsRehash: false };
    }

    const derived = await argon2Async({
      message: password,
      nonce: salt,
      memory,
      passes,
      parallelism,
      tagLength: expected.length,
    });

    const valid = derived.length === expected.length && timingSafeEqual(derived, expected);
    const needsRehash =
      valid &&
      (!getArgon2Fn() ||
        memory < ARGON2_PARAMS.memory ||
        passes < ARGON2_PARAMS.passes ||
        parallelism !== ARGON2_PARAMS.parallelism ||
        expected.length !== ARGON2_PARAMS.tagLength);

    return { valid, needsRehash };
  }
}
