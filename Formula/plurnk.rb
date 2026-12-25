class Plurnk < Formula
  desc "Agentic operating environment: CLI, Term, Web, and ACPv2 daemon"
  homepage "https://github.com/plurnk/plurnk"
  url "https://registry.npmjs.org/@plurnk/plurnk/-/plurnk-14.2.0.tgz"
  sha256 "60dda4d768eb5756c0ed0619f22bdcc5f907dcb71a2bfeb946039cdcf7ab3b67"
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
    (bin/"plurnk").write_env_script cli_entry, PATH: "#{node_bin}:${PATH}"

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
    (bin/"plurnk-service").write_env_script service_entry, PATH: "#{node_bin}:${PATH}"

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
