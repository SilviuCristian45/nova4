import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
  normalizeStandaloneForLinux,
  parseArgs as parseBuildArgs,
  resolveApiProdPackages,
  writeTarGzFromDir,
} from "./vps-lite-build.mjs";
import {
  buildRemoteDeployScript,
  buildRemoteSetupScript,
  parseArgs as parseDeployArgs,
} from "./vps-lite-deploy.mjs";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("resolveApiProdPackages resolves production API packages and excludes dev/web/non-Linux deps", () => {
  const lockfile = JSON.parse(readFileSync(path.join(ROOT_DIR, "package-lock.json"), "utf8"));
  const resolved = resolveApiProdPackages(lockfile.packages || {});

  assert.ok(resolved.length > 100, `Expected >100 prod packages, got ${resolved.length}`);
  assert.ok(resolved.includes("node_modules/@nestjs/core"), "Missing @nestjs/core");
  assert.ok(resolved.includes("node_modules/pg"), "Missing pg");
  assert.ok(resolved.includes("node_modules/bcryptjs"), "Missing bcryptjs");
  assert.ok(
    resolved.includes("apps/api/node_modules/typeorm") || resolved.includes("node_modules/typeorm"),
    "Missing typeorm",
  );
  assert.ok(!resolved.includes("node_modules/next"), "Web dependency 'next' should not be in API bundle");
  assert.ok(!resolved.includes("node_modules/jest"), "Dev dependency 'jest' should not be in API bundle");
  assert.ok(!resolved.includes("apps/api/node_modules/ts-node"), "Optional dev peer 'ts-node' should be excluded");
  assert.ok(
    !resolved.some((p) => p.includes("win32") || p.includes("darwin")),
    "Non-Linux packages must be excluded",
  );
});

test("normalizeStandaloneForLinux strips sharp binaries and converts Windows paths to POSIX", () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "replog-lite-norm-"));
  try {
    mkdirSync(path.join(tmpDir, "node_modules", "@img", "sharp-win32-x64"), { recursive: true });
    mkdirSync(path.join(tmpDir, "node_modules", "sharp"), { recursive: true });
    mkdirSync(path.join(tmpDir, "apps", "web", ".next"), { recursive: true });

    writeFileSync(path.join(tmpDir, "node_modules", "@img", "sharp-win32-x64", "libvips.dll"), "fake");
    writeFileSync(path.join(tmpDir, "node_modules", "sharp", "index.js"), "fake");

    writeFileSync(
      path.join(tmpDir, "apps", "web", ".next", "required-server-files.json"),
      JSON.stringify({
        appDir: "D:\\nova4\\apps\\web",
        relativeAppDir: "apps\\web",
        files: [".next\\package.json", ".next\\server\\app-paths-manifest.json"],
        config: {
          outputFileTracingRoot: "D:\\nova4\\",
          turbopack: { root: "D:\\nova4\\" },
        },
      }),
    );

    writeFileSync(
      path.join(tmpDir, "apps", "web", "server.js"),
      `const path = require('path')\r\nconst nextConfig = {"output":"standalone","outputFileTracingRoot":"D:\\\\nova4\\\\","turbopack":{"root":"D:\\\\nova4\\\\"}}\r\nstartServer()\r\n`,
    );

    normalizeStandaloneForLinux(tmpDir, "/opt/replog/current/web");

    assert.equal(existsSync(path.join(tmpDir, "node_modules", "@img")), false);
    assert.equal(existsSync(path.join(tmpDir, "node_modules", "sharp")), false);

    const reqFiles = JSON.parse(
      readFileSync(path.join(tmpDir, "apps", "web", ".next", "required-server-files.json"), "utf8"),
    );
    assert.equal(reqFiles.appDir, "/opt/replog/current/web/apps/web");
    assert.equal(reqFiles.relativeAppDir, "apps/web");
    assert.deepEqual(reqFiles.files, [".next/package.json", ".next/server/app-paths-manifest.json"]);
    assert.equal(reqFiles.config.outputFileTracingRoot, "/opt/replog/current/web");
    assert.equal(reqFiles.config.turbopack.root, "/opt/replog/current/web");

    const serverJs = readFileSync(path.join(tmpDir, "apps", "web", "server.js"), "utf8");
    assert.ok(!serverJs.includes("\r\n"), "server.js should use LF endings");
    assert.ok(!serverJs.includes("D:\\\\nova4"), "server.js should not contain Windows drive paths");
    assert.ok(serverJs.includes('"/opt/replog/current/web"'));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("writeTarGzFromDir creates valid POSIX tar.gz including PAX long paths (>100 bytes)", async () => {
  const tmpDir = mkdtempSync(path.join(os.tmpdir(), "replog-lite-tar-"));
  const srcDir = path.join(tmpDir, "src");
  const outFile = path.join(tmpDir, "bundle.tar.gz");
  try {
    const longNested = path.join(
      srcDir,
      "api",
      "node_modules",
      "@very-long-scope-name",
      "very-long-package-name-for-pax-header-testing",
      "dist",
      "sub-directory",
    );
    mkdirSync(longNested, { recursive: true });
    writeFileSync(path.join(srcDir, "meta.json"), '{"ok":true}\n');
    writeFileSync(path.join(longNested, "long-filename-exceeding-one-hundred-bytes-total.js"), "module.exports = 42;\n");

    const { entryCount } = await writeTarGzFromDir(srcDir, outFile);
    assert.ok(entryCount >= 8);

    const tarBuf = gunzipSync(readFileSync(outFile));
    assert.equal(tarBuf.length % 512, 0, "Tar stream must be padded to 512-byte blocks");
    const asText = tarBuf.toString("utf8");
    assert.ok(asText.includes("meta.json"));
    assert.ok(asText.includes('{"ok":true}'));
    assert.ok(
      asText.includes(
        "path=api/node_modules/@very-long-scope-name/very-long-package-name-for-pax-header-testing/dist/sub-directory/long-filename-exceeding-one-hundred-bytes-total.js\n",
      ),
      "Expected PAX extended header record for path > 100 bytes",
    );
    assert.ok(asText.includes("module.exports = 42;"));
  } finally {
    rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("vps-lite build and deploy argument parsers and remote scripts work cleanly", () => {
  const buildOpts = parseBuildArgs(["--services", "web", "--cache-mb", "12", "--skip-build"]);
  assert.deepEqual(buildOpts.services, ["web"]);
  assert.equal(buildOpts.cacheMb, "12");
  assert.equal(buildOpts.skipBuild, true);

  const deployOpts = parseDeployArgs(
    ["--host", "ubuntu@1.2.3.4", "--domain", "fit.example.com", "--setup", "--keep-releases", "3", "--dry-run"],
    {},
  );
  assert.equal(deployOpts.host, "ubuntu@1.2.3.4");
  assert.equal(deployOpts.domain, "fit.example.com");
  assert.equal(deployOpts.setup, true);
  assert.equal(deployOpts.keepReleases, 3);

  const setupScript = buildRemoteSetupScript(deployOpts, "/tmp/setup-1");
  assert.ok(setupScript.includes("--domain 'fit.example.com'"));
  assert.ok(setupScript.includes("vps-lite-setup.sh"));

  const deployScript = buildRemoteDeployScript(deployOpts, "/tmp/deploy-1", "replog-lite-bundle.tar.gz");
  assert.ok(deployScript.includes("KEEP_RELEASES=3"));
  assert.ok(deployScript.includes("rollback()"));
  assert.ok(deployScript.includes("http://127.0.0.1:4000/api/v1/health"));
  assert.ok(deployScript.includes("http://127.0.0.1:3000/offline"));
});

test("vps-lite-deploy.mjs --dry-run runs without executing SSH", () => {
  const res = spawnSync(
    process.execPath,
    [path.join(ROOT_DIR, "scripts", "vps-lite-deploy.mjs"), "--host", "ubuntu@127.0.0.1", "--dry-run"],
    { cwd: ROOT_DIR, encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  assert.ok(res.stdout.includes("[dry-run] scp"));
  assert.ok(res.stdout.includes("[dry-run] ssh"));
});
