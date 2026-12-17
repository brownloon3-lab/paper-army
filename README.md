# Draw to Defnese

A hand-drawn browser battlefield strategy game built with React, TypeScript,
Vite, and the HTML Canvas API.

## Features

- Ten-wave progression with a final boss battle
- Coin economy with purchasable soldier classes and enemy rewards
- Ink Farmers with wavy-line drawing, five-unit production limit, and
  200-ink storage capacity
- Drawing-based soldier summons: circle, X, triangle, square, zigzag, star,
  diamond, plus, and vertical line
- Swordsmen, archers, spearmen, shield guards, berserkers, commanders, medics,
  and engineers
- Formation movement, ink costs, spawning cooldowns, and soldier limits
- Defensive fences that can be repaired by engineers
- Configurable wave difficulty, enemy variety, and per-class spawn cooldowns
- Preparation breaks, remaining enemy count, victory/defeat screens, retry,
  and main-menu flows
- Melee and ranged combat, health bars, movement, attacks, and defeat animations
- Blue friendly markers and red enemy markers
- Pencil, eraser, undo, clear, pause, and start-war controls
- Responsive mouse and touchscreen support
- Installable PWA with offline gameplay after the first successful load
- Local progress saving for coins, unlocked soldiers, highest wave, selection,
  and sound preference
- Optional music is downloaded only when playback is requested

The app shell, styles, icons, and loading artwork are cached by the service
worker. Player progress is stored in this browser's local storage and does not
sync between devices.

## Run

```bash
npm run dev
```

## Validate

```bash
npm run lint
npm run build
```
