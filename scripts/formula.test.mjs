import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { fetchFormulaMetadata, renderFormula, verifyTarballIntegrity } from "./update-formula.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FORMULA_PATH = resolve(ROOT, "Formula", "plurnk.rb");

test("Formula/plurnk.rb passes ruby syntax check and matches renderFormula output", async () => {
    const formula = await readFile(FORMULA_PATH, "utf8");
    const rubyCheck = spawnSync("ruby", ["-c", FORMULA_PATH], { encoding: "utf8" });
    if (rubyCheck.error?.code !== "ENOENT") {
        assert.equal(rubyCheck.status, 0, `${rubyCheck.stdout}\n${rubyCheck.stderr}`);
    }

    const urlMatch = /^\s*url "([^"]+)"$/mu.exec(formula);
    const shaMatch = /^\s*sha256 "([0-9a-f]{64})"$/mu.exec(formula);
    assert.ok(urlMatch, "formula declares url");
    assert.ok(shaMatch, "formula declares 64-char hex sha256");
    assert.equal(formula, renderFormula({ url: urlMatch[1], sha256: shaMatch[1] }));
    assert.doesNotMatch(formula, /^require "language\/node"/mu, "avoid deprecated language/node require");
    assert.match(formula, /std_npm_args\(ignore_scripts: true\)/u);
    assert.match(formula, /arg\.start_with\?\("--min-release-age="\)/u);
    assert.match(formula, /bash_completion\.install_symlink/u);
    assert.match(formula, /PLURNK_SERVICE_UPDATEABLE: "0"/u);
});

test("renderFormula and fetchFormulaMetadata validate URLs, checksums, and registry integrity", async () => {
    assert.throws(() => renderFormula({ url: "https://evil.example/plurnk.tgz", sha256: "a".repeat(64) }), /Unexpected npm tarball URL/u);
    assert.throws(() => renderFormula({ url: "https://registry.npmjs.org/@plurnk/plurnk/-/plurnk-12.0.0.tgz", sha256: "short" }), /Invalid SHA-256/u);

    const payload = Buffer.from("synthetic-tarball-payload", "utf8");
    const sha1 = createHash("sha1").update(payload).digest("hex");
    const sha256 = createHash("sha256").update(payload).digest("hex");
    const sha512 = `sha512-${createHash("sha512").update(payload).digest("base64")}`;

    assert.equal(verifyTarballIntegrity(payload, { shasum: sha1, integrity: sha512 }), sha256);
    assert.throws(() => verifyTarballIntegrity(payload, { shasum: "0".repeat(40), integrity: sha512 }), /SHA-1 mismatch/u);
    assert.throws(() => verifyTarballIntegrity(payload, { shasum: sha1, integrity: "sha512-bad" }), /SHA-512 integrity mismatch/u);

    const tarballUrl = "https://registry.npmjs.org/@plurnk/plurnk/-/plurnk-12.0.0.tgz";
    const meta = await fetchFormulaMetadata("12.0.0", async (url) => {
        if (String(url).endsWith("/12.0.0")) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    version: "12.0.0",
                    dist: { tarball: tarballUrl, shasum: sha1, integrity: sha512 },
                }),
            };
        }
        return {
            ok: true,
            status: 200,
            arrayBuffer: async () => payload,
        };
    });
    assert.deepEqual(meta, { version: "12.0.0", url: tarballUrl, sha256 });
});
