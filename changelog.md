# Changelog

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
