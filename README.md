# Plurnk Homebrew Tap

Official [Homebrew](https://brew.sh) tap for [Plurnk](https://github.com/plurnk/plurnk) (`plurnk` CLI, **Plurnk Term**, **Plurnk Web**, and the [`plurnk-service`](https://github.com/plurnk/plurnk-service) ACPv2 daemon) on macOS and Linux.

## Install

```sh
brew install plurnk/tap/plurnk
plurnk        # interactive terminal
plurnk web    # open browser UI (or `plurnk web --app` for a standalone window)
```

Installing `plurnk` places both `plurnk` and `plurnk-service` on `PATH` (pinned to Homebrew's Node.js 26+ runtime regardless of active `nvm` / `fnm` project shells), along with `man plurnk`, `man plurnk-service`, and `bash`, `zsh`, and `fish` completions.

## Background Service (`brew services`)

`plurnk` autostarts `plurnk-service` on demand when nothing listens on `127.0.0.1:1066`. To supervise `plurnk-service` continuously across logins via `launchd` (macOS) or `systemd --user` (Linux):

```sh
brew services start plurnk
```

Store provider API keys in the encrypted daemon store (`plurnk daemon config set <KEY>`) or in `~/.config/plurnk/.env` (`0600`), as `launchd` and `systemd` do not source interactive shell profiles.

## Upgrade

```sh
brew update
brew upgrade plurnk
brew services restart plurnk   # if supervised via brew services
```

## Maintainers

Update [`Formula/plurnk.rb`](Formula/plurnk.rb) against a published `@plurnk/plurnk` release and verify checksums + Ruby syntax:

```sh
npm run update          # or: npm run update -- 12.0.0
npm test
```

## License

[MIT](LICENSE).
