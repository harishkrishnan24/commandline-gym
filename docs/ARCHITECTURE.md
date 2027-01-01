# How Commandline gym is built

Everything runs in the browser. There is no server and no account.

```
tracks/        lessons and quests, one YAML file each (see LESSONS.md)
src/sim/       the simulated machine: plain TypeScript, no DOM, no React
  api.ts         interfaces the game relies on
  screen.ts      every program draws to a grid of cells, like a real terminal
  keys.ts        key notation ("<C-w>", "<Esc>"), shared by lessons, macros and the keyboard
  fs.ts          the filesystem
  shell/         bash-like shell and commands
  vim/           Neovim
  machine.ts     ties them together
src/game/      lesson format, loading, goals, sessions, progress
src/scenes/    map and lesson artwork for each theme
src/themes/    design tokens (CSS variables) for each theme
src/ui/        React interface. UI SDK components are only imported in src/ui/kit/
scripts/       conformance tests against real bash and real Neovim
```

## Rules

- `src/sim` never imports from `src/game`, `src/ui` or `src/scenes`.
- The simulators must match the real programs for everything they support. Unsupported input gives a clear message that says so; it never pretends to work.
- Every lesson's `keys` are played through the simulator in the tests, so a lesson that cannot be finished cannot be merged.
- Themes change artwork and tokens only. Behaviour and text stay the same.
- Progress lives in `localStorage` under one versioned key.

## Cell styles

`Cell.s` is a space-separated list of class names. The full set:

`dim bold rev err warn ok` general ·
`user path` prompt ·
`dir exe link` file listings ·
`nr nr-cur tilde status msg` Neovim chrome ·
`sel match match-cur` selection and search ·
`comment string kw num fn key` syntax

## Theme tokens

Each theme sets these on `:root[data-theme="night|pixel|blueprint"]`:

`--bg --ink --ink-soft --panel --panel-2 --line --accent --on-accent --hot --on-hot --ok --bad
--term-bg --term-ink --term-dim --term-cursor --term-sel --term-match --term-status --term-status-ink
--syn-comment --syn-string --syn-kw --syn-num --syn-fn --syn-key --syn-dir --syn-exe --syn-link
--k-motion --k-operator --k-object --k-action --k-mode --k-count --k-char --k-ex --k-search --k-shell (key colours by grammar role)
--font-head --font-ui --font-mono --head-weight --radius --radius-sm --shadow --border`
