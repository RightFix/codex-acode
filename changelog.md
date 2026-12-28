# Changelog
## 0.2.3
- Updated readme.

## 0.2.2
- Resolved installation  bug.
- Release of stable version.

## 0.2.1

- Bump version for the terminal-cleanup fix commit.
- Remove leftover terminal environment export lines from terminal-launched commands.

## 0.2.0

- Replace npm-based installation with the official Codex installer (`curl -fsSL https://chatgpt.com/codex/install.sh | sh`).
- Use plain `codex` commands (no PATH guessing, no OS-specific paths).
- Clear errors for missing curl/sh, installer failure, and post-install verification failure.
- Diagnostics report `command -v`, `HOME`, and `PATH` only.
- Remove leftover terminal environment export lines from terminal-launched commands.

## 0.1.3

- Fix verification when Node/npm are installed but not discoverable on PATH.
- Locate Node, npm, and the CLI from absolute candidate paths and apk package metadata.
- Improve Diagnose Install output.

## 0.1.2

- Verify both Node.js and npm before skipping Alpine dependency installation.
- Install `nodejs` and `npm` when either is missing, then re-check before npm install.
- Ensure the Alpine terminal environment is ready before running Executor commands.
- Include Node/npm diagnostics when runtime verification fails.

## 0.1.1

- Fix install verification and terminal launch when npm global bin is not on PATH.
- Resolve binary paths using `npm prefix -g` with `~/.local/bin` fallback.
- Add `Codex: Diagnose Install` command and include diagnostics in verification errors.

## 0.1.0

- Initial release.
- npm-based install/update/uninstall for `@openai/codex`.
- Live install log page with streamed npm output, cancel/retry, and version verification.
- Secure API key/provider settings using Acode's encrypted plugin context.
- Environment injection into the Codex terminal session.
- Side button and commands to open Codex in the active project directory.
