import { createHash } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const FORMULA_PATH = resolve(ROOT, "Formula", "plurnk.rb");
const REGISTRY_BASE = "https://registry.npmjs.org/@plurnk/plurnk";

export const renderFormula = ({ url, sha256 }) => {
    if (typeof url !== "string" || !/^https:\/\/registry\.npmjs\.org\/@plurnk\/plurnk\/-\/plurnk-\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\.tgz$/u.test(url)) {
        throw new Error(`Unexpected npm tarball URL: ${String(url)}`);
    }
    if (typeof sha256 !== "string" || !/^[0-9a-f]{64}$/u.test(sha256)) {
        throw new Error(`Invalid SHA-256 hex digest: ${String(sha256)}`);
    }
    return `class Plurnk < Formula
  desc "Agentic operating environment: CLI, Term, Web, and ACPv2 daemon"
  homepage "https://github.com/plurnk/plurnk"
  url "${url}"
  sha256 "${sha256}"
  license "MIT"

  livecheck do
    url "https://registry.npmjs.org/@plurnk/plurnk/latest"
    strategy :json do |json|
      json["version"]
    end
  end

  depends_on "node"

  def install
    npm_args = std_npm_args(ignore_scripts: true).reject do |arg|
      arg == "--build-from-source" || arg.start_with?("--min-release-age=")
    end
    system "npm", "install", *npm_args

    node_bin = Formula["node"].opt_bin
    cli_root = libexec/"lib/node_modules/@plurnk/plurnk"
    cli_entry = cli_root/"bin/plurnk.js"
    cli_entry.chmod 0755
    (bin/"plurnk").write_env_script cli_entry, PATH: "#{node_bin}:\${PATH}"

    man1.install_symlink cli_root/"dist/posix/man/plurnk.1"
    bash_completion.install_symlink cli_root/"dist/posix/completions/plurnk.bash" => "plurnk"
    zsh_completion.install_symlink cli_root/"dist/posix/completions/_plurnk" => "_plurnk"
    fish_completion.install_symlink cli_root/"dist/posix/completions/plurnk.fish" => "plurnk.fish"

    service_candidates = [
      cli_root/"node_modules/@plurnk/plurnk-service",
      libexec/"lib/node_modules/@plurnk/plurnk-service",
    ]
    service_root = service_candidates.find { |candidate| (candidate/"dist/service.js").exist? }
    return if service_root.nil?

    service_entry = service_root/"dist/service.js"
    service_entry.chmod 0755
    (bin/"plurnk-service").write_env_script service_entry, PATH: "#{node_bin}:\${PATH}"

    man1.install_symlink service_root/"dist/man/plurnk-service.1" if (service_root/"dist/man/plurnk-service.1").exist?
    if (service_root/"dist/completions/plurnk-service.bash").exist?
      bash_completion.install_symlink service_root/"dist/completions/plurnk-service.bash" => "plurnk-service"
    end
    if (service_root/"dist/completions/_plurnk-service").exist?
      zsh_completion.install_symlink service_root/"dist/completions/_plurnk-service" => "_plurnk-service"
    end
    if (service_root/"dist/completions/plurnk-service.fish").exist?
      fish_completion.install_symlink service_root/"dist/completions/plurnk-service.fish" => "plurnk-service.fish"
    end
  end

  service do
    run [opt_bin/"plurnk-service", "start"]
    keep_alive successful_exit: false
    environment_variables PATH: std_service_path_env,
                          NODE_OPTIONS: "--max-semi-space-size=4",
                          PLURNK_SERVICE_UPDATEABLE: "0"
    log_path var/"log/plurnk-service.log"
    error_log_path var/"log/plurnk-service.log"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/plurnk --version")
    assert_match "@plurnk/plurnk-service@", shell_output("#{bin}/plurnk-service --version")
    assert_match "_plurnk()", shell_output("#{bin}/plurnk completion bash")
  end
end
`;
};

export const verifyTarballIntegrity = (bytes, dist) => {
    if (typeof dist?.shasum === "string" && dist.shasum.length > 0) {
        const actualSha1 = createHash("sha1").update(bytes).digest("hex");
        if (actualSha1 !== dist.shasum) {
            throw new Error(`Tarball SHA-1 mismatch: expected ${dist.shasum}, got ${actualSha1}`);
        }
    }
    if (typeof dist?.integrity === "string" && dist.integrity.startsWith("sha512-")) {
        const actualIntegrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
        if (actualIntegrity !== dist.integrity) {
            throw new Error(`Tarball SHA-512 integrity mismatch: expected ${dist.integrity}, got ${actualIntegrity}`);
        }
    }
    return createHash("sha256").update(bytes).digest("hex");
};

export const fetchFormulaMetadata = async (selector = "latest", fetchImpl = globalThis.fetch) => {
    const metaRes = await fetchImpl(`${REGISTRY_BASE}/${encodeURIComponent(selector)}`);
    if (!metaRes.ok) {
        throw new Error(`Registry metadata request failed (${metaRes.status}) for @plurnk/plurnk@${selector}`);
    }
    const manifest = await metaRes.json();
    const url = manifest?.dist?.tarball;
    if (typeof url !== "string") {
        throw new Error(`Registry metadata for @plurnk/plurnk@${selector} lacks dist.tarball`);
    }
    const tgzRes = await fetchImpl(url);
    if (!tgzRes.ok) {
        throw new Error(`Tarball download failed (${tgzRes.status}): ${url}`);
    }
    const bytes = Buffer.from(await tgzRes.arrayBuffer());
    const sha256 = verifyTarballIntegrity(bytes, manifest.dist);
    return { version: manifest.version, url, sha256 };
};

if (import.meta.main) {
    const selector = process.argv[2] ?? "latest";
    const { version, url, sha256 } = await fetchFormulaMetadata(selector);
    await writeFile(FORMULA_PATH, renderFormula({ url, sha256 }), "utf8");
    console.log(`Updated Formula/plurnk.rb -> @plurnk/plurnk@${version} (${sha256})`);
}
