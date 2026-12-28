# Ashes of Oakhaven

![Ashes of Oakhaven Cover](release/ashes-of-oakhaven-cover.png)

A browser-based dark fantasy roguelike RPG with world memory, deep build crafting, and five escalating regions — built in vanilla HTML, CSS, and JavaScript.

**Play on itch.io:** https://pigglettheppig.itch.io/ashes-of-oakhaven  
**Current Version:** `v0.4.11`

## Features
- **Five Escalating Regions:** Plains, Forest, Desert, Hills, and Mountains, each with terrain danger tiers, unique regional gear visuals, shrines, towns, and region bosses.
- **Permadeath with World Memory:** Fallen heroes leave their bodies—and gear—on the map for the next adventurer to recover, while the Goodman remembers past runs.
- **Build Crafting:** Balance six core attributes (`STR`, `DEX`, `INT`, `CON`, `CHA`, `WIZ`) across 9 equipment slots, 1H dual-wielding, 2H weapons, ranged volleys, shields, enhancements, and leveling attributes.
- **Endgame & True Ending:** Challenge the Ancient Dragon, face the cycle of the Forsaken Hero, or uncover the Djinn's wishes and the true ending.

## Running Locally
No build step is required. Open `index.html` directly in a browser, or serve the project directory with any static HTTP server:

```bash
npx serve .
```

## Publishing to itch.io
```powershell
powershell -ExecutionPolicy Bypass -File .\publish_itch.ps1
```
