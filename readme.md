# Codex for Acode

Install and launch [Codex CLI](https://developers.openai.com/codex/cli) inside Acode's built-in Alpine terminal.

## Features

- npm-based installation of `@openai/codex`
- Secure API key/provider settings stored with Acode's encrypted plugin context
- Environment variables injected into the Codex terminal session
- Install/update/uninstall/version/auth-status commands
- Side button to launch Codex in the active project directory
- Live install log page with cancel/retry

## Installation

1. Open **Settings > Plugins**
2. Search for **Codex**
3. Tap **Install**

## Authentication and API Keys

Go to **Settings > Plugins > Codex** to configure optional credentials:

- OpenAI API Key
- Codex API Key
- Codex Access Token
- OpenAI Base URL
- OpenAI Organization ID
- AWS Bedrock credentials
- Google credentials path
- Three custom `NAME=value` environment slots

Values are stored with Acode's encrypted plugin secret storage, not plain settings or local storage. Leave a field blank and confirm to clear it.

You do **not** need API keys if you have a ChatGPT plan that includes Codex. Run `codex` and choose **Sign in with ChatGPT**. Saved keys are exported into the terminal before Codex starts.

## Usage

### Commands

- `Codex: Open` - open Codex in the current project directory
- `Codex: Auth Status` - run `codex login status`
- `Codex: Check Version` - show the installed version
- `Codex: Install` - install Node.js/npm if needed, then install `@openai/codex`
- `Codex: Update` - update to the latest npm release
- `Codex: Uninstall` - remove the global npm package
- `Codex: Show Menu` - open the action menu
- `Codex: Diagnose Install` - show Node/npm/PATH/binary diagnostics

### Getting Started

1. Install the plugin
2. Optionally add credentials in plugin settings
3. Open a project folder in Acode
4. Tap the side button or run `Codex: Open`
5. Sign in with ChatGPT or an API key on first run

## Requirements

- Acode with terminal/Executor support
- Internet connection for installation and AI providers
- Alpine dependencies are installed automatically when missing

## License

AGPL-3.0
