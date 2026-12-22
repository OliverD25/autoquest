# Write a theme

A theme is one CSS file. It changes how the screen looks and changes nothing in the game. Every theme reads the same game state, so you never touch the engine.

## How it works

- Each theme is one file in web/src/themes/. The file name is the theme id: orest.css is the theme orest.
- The screen loads every file in that folder by itself. There is no list to edit.
- The file has one block that starts with `[data-theme="<id>"]`. The page sets `data-theme` on the page, and the block gives all its CSS variables (names that start with `--`) a value.
- The choice is saved in the browser. `?theme=<id>` in the address picks a theme, for example `http://127.0.0.1:8090/?theme=forest`. The **Theme** list in the top bar shows every theme.
- The 3D scenes (the world, the character) read the same variables once when they start. This is why picking a theme reloads the page.
- The list shows the id with a capital letter by default. To show a nicer name, add one line to `THEME_LABELS` in `web/src/theme.ts`.

## The layout of Main

A theme can also choose how Main is laid out. By default it shows cards with the 3D world on top. The Dashboard theme shows tables of numbers instead. To give your theme the tables, add one line to `THEME_LAYOUTS` in `web/src/theme.ts`: `<your id>: "table"`. The other views keep their layout and take only your colours.

## The variables

Define every variable below. A test (`tests/web-theme.test.ts`) fails when a theme misses one that the Cyberpunk theme has.

| Variable | What it colours or sets |
| --- | --- |
| `--bg` | The page, and the background of the 3D scenes |
| `--panel` | Cards and panels, and the ground of the 3D world |
| `--line` | Borders, and the bed under the towers |
| `--track` | The empty part of progress bars |
| `--text`, `--muted` | Normal text and quiet text |
| `--accent` | The main highlight: the brand, the active button, the XP bar, the glow on a level up |
| `--pink`, `--blue`, `--amber`, `--violet` | Extra colours for roofs, water, notes and the groups |
| `--leaf` | Leaves of the trees |
| `--rust`, `--rust-line`, `--rust-fill` | The look of an idle ("rusty") project: its dull colour, edge and fill |
| `--group-1` to `--group-5` | The colours of the groups, in order. A sixth group starts again at the first |
| `--font` | The font of the whole page |
| `--radius`, `--radius-small`, `--radius-pill` | How round the corners are |
| `--shadow-glow`, `--shadow-panel`, `--text-glow` | Glow around the active button, the panel border, and the glow on big text. Use `none` for a flat look |
| `--scene-fog`, `--scene-ground`, `--scene-body` | In 3D: the far colour, the ground colour and the colour of the solid part of every building |
| `--scene-light` | The colour of the light in 3D |
| `--link-glow` | `1` draws the tool traces on the floor as lit lines with a halo and a moving dot, `0` draws them thin and plain |
| `--world-gap`, `--world-side-width` | In the World: the space between the stage edge and the panels on it, and the width of the project card on the right |
| `--minimap-width`, `--minimap-height` | The size of the overview map in the bottom right corner of the World screen |

## The color-scheme line and the dark variant

`color-scheme: dark;` or `color-scheme: light;` is the first line of the block. It tells the browser which kind of theme this is, so scroll bars and form controls match. Without it, a browser in dark mode can darken a light theme by force and leave the 3D scenes white.

A light theme may also follow the system. The Minimal theme does it: after its light block it has a second block inside `@media (prefers-color-scheme: dark)` with the dark values. Copy that pattern if you want one theme to give both looks. A theme that is always dark or always light needs no second block.

## A complete small theme

This is the real file `examples/theme-example/forest.css`. It is an example only: it is not one of the themes of the screen. Copy it, rename the block (`[data-theme="forest"]`) and the file, and change the colours.

```css
[data-theme="forest"] {
  color-scheme: dark;
  --bg: #0d1511;
  --panel: #14201a;
  --line: #25382d;
  --track: #1d2c24;
  --text: #dfeee4;
  --muted: #93aa9b;
  --accent: #8bd36b;
  --pink: #f08fa0;
  --blue: #6fc3d6;
  --amber: #f2c14e;
  --violet: #b69cf0;
  --rust: #5d6a60;
  --rust-line: #9aab9f;
  --rust-fill: #27342c;
  --leaf: #5fcf7e;
  --group-1: var(--accent);
  --group-2: var(--pink);
  --group-3: var(--blue);
  --group-4: var(--amber);
  --group-5: var(--violet);
  --font: ui-rounded, "Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif;
  --radius: 10px;
  --radius-small: 6px;
  --radius-pill: 14px;
  --shadow-glow: 0 0 10px color-mix(in srgb, var(--accent) 25%, transparent);
  --shadow-panel: 0 0 0 1px var(--line);
  --text-glow: none;
  --scene-fog: var(--bg);
  --scene-ground: var(--panel);
  --scene-body: #1c2b23;
  --link-glow: 1;
  --scene-light: #eaf5ec;
  --world-gap: 10px;
  --world-side-width: 320px;
  --minimap-width: 160px;
  --minimap-height: 110px;
}
```

Then:

1. Save the file as `web/src/themes/<your id>.css` and rename the block to `[data-theme="<your id>"]`.
2. Optional: add `<your id>: "Your name"` to `THEME_LABELS` in `web/src/theme.ts`.
3. Start the screen as in the README, and open `http://127.0.0.1:8090/?theme=<your id>`. Look at **Main**, **World** and **Character**.
4. Run `pnpm test` to check that no variable is missing.

To try Forest as it is:

1. Copy `examples/theme-example/forest.css` into `web/src/themes/`.
2. Add `forest: "Forest"` to `THEME_LABELS` in `web/src/theme.ts`.
3. Run `pnpm build` again and start the screen. Open `?theme=forest`.

Forest looked right on the Main, World and Character views. A test (`tests/web-theme.test.ts`) checks that the example defines every variable that Cyberpunk defines.

