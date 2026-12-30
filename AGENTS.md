# Ashes of Oakhaven — Release & Publishing Rules

Whenever code, balance, UI, or asset changes are made to **Ashes of Oakhaven**:

1. **Always Bump the Version Number**
   - Increment `GAME_VERSION` in `entity.js` on every change so players automatically refresh cleanly (mismatched save versions start fresh rather than loading stale state).
   - Only the exact current version can load. On any version mismatch, clear hero and shop saves together. Do not migrate saves or keep an allowlist of older versions. Preserve sound and speed settings.
   - Keep `<title>` and every `?v=<version>` asset query string in `index.html` (and any version references in `main.js` or test scripts) synced to the exact same version string.

2. **Verify Before Publishing**
   - Validate all 6 JS files (`audio.js`, `entity.js`, `map.js`, `combat_sprites.js`, `combat.js`, `main.js`) with `node --check` and run the relevant automated/browser checks.

3. **Auto-Publish to itch.io via Butler**
   - After every verified change and version bump, automatically push the updated HTML5 build to `pigglettheppig/ashes-of-oakhaven:html5` by running:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\publish_itch.ps1
     ```
   - `publish_itch.ps1` validates version sync and JS syntax, stages only the 8 runtime files (`index.html`, `style.css`, `audio.js`, `entity.js`, `map.js`, `combat_sprites.js`, `combat.js`, `main.js`), pushes via `butler`, and verifies `butler status`.
   - Do not skip publishing unless the user explicitly asks to hold off on pushing to itch.io.
