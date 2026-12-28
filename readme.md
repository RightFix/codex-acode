# Codex for Acode

A plugin to install and launch [OpenAI Codex CLI](https://github.com/openai/codex) inside Acode's terminal.

## Features

- Official installer: downloads and installs Codex via `npm install -g @openai/codex`
- Terminal TUI launch in the active project directory
- Install/update/uninstall and diagnostics commands

## Installation

1. Download `dist.zip` from [Releases](https://github.com/RightFix/codex-acode/releases).
2. In Acode: **Settings > Plugins > Add Plugin**.
3. Select `dist.zip` and confirm.

## Usage

**Commands** (Command Palette):
- `Codex: Open` - open Codex in a terminal
- `Codex: Check Version` - show the installed version
- `Codex: Install` - run the official installer
- `Codex: Update` - re-run the official installer
- `Codex: Uninstall` - remove the codex command


## How It Works

```bash
npm install -g @openai/codex
```

It installs codex as golbal npm package

## Development

```bash
npm install
npm run build
```

## License

AGPL-3.0 - see [LICENSE](LICENSE).
