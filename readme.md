# Codex for Acode

A plugin to install and launch [OpenAI Codex CLI](https://github.com/openai/codex) inside Acode's terminal.

## Features

- Official installer: downloads and installs Codex via `curl -fsSL https://chatgpt.com/codex/install.sh | sh`
- Terminal TUI launch in the active project directory
- Secure plugin settings for `OPENAI_API_KEY` and common Codex environment variables
- Install/update/uninstall and diagnostics commands

## Installation

1. Download `dist.zip` from [Releases](https://github.com/RightFix/codex-acode/releases).
2. In Acode: **Settings > Plugins > Add Plugin**.
3. Select `dist.zip` and confirm.

## Usage

**Commands** (Command Palette):
- `Codex: Open` - open Codex in a terminal
- `Codex: Auth Status` - run `codex login status`
- `Codex: Diagnose Install` - show curl/command/PATH diagnostics
- `Codex: Check Version` - show the installed version
- `Codex: Install` - run the official installer
- `Codex: Update` - re-run the official installer
- `Codex: Uninstall` - remove the codex command

## Settings

Open Acode plugin settings for Codex to configure:
- `OPENAI_API_KEY` (optional; stored encrypted)
- `OPENAI_BASE_URL` (optional)
- `CODEX_HOME` (optional)
- `CODEX_SANDBOX` (optional)

Only set what you need. ChatGPT sign-in can work without an API key.

## How It Works

```bash
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

The installer places `codex` on your PATH. The plugin then runs `codex` in an Acode terminal session.

## Development

```bash
npm install
npm run build
```

## License

AGPL-3.0 - see [LICENSE](LICENSE).
