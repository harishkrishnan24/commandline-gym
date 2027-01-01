# Writing lessons and quests

One YAML file is one lesson. Its path gives its order and id: `tracks/<track>/<NN-stage>/<NN-name>.yaml`.

```yaml
kind: lesson            # or quest
title: Look around
summary: See what is in a folder, including what is hidden.
skills: [ls, ls-a]      # ids from tracks/<track>/skills.yaml
start: { app: shell, cwd: ~ }      # or { app: nvim, open: notes.txt, cursor: [1, 1] }
files:                  # relative to ~ unless the path starts with /. null makes a folder. See "Mode, owner and time" below.
  notes.txt: |
    first line
  projects/: null
teach: |
  Markdown shown beside the terminal.
steps:
  - say: List what is in this folder.
    keys: ls<CR>        # one good solution, in Vim key notation
    hint: Two letters, short for "list".
    why: What the learner should take away, shown once solved.
    goal: { ran: '^ls\s*$' }
  - say: Check which folder you are in.   # a recall step: it never names the command
    recall: [pwd]
    keys: pwd<CR>
    hint: Three letters, short for "print working directory".
    goal: { ran: '^pwd\s*$' }
more:                   # optional reading
  - kind: history       # theory, history, expert or pitfall
    title: Why so short?
    body: Markdown.
    photo: teletype     # optional id from public/photos/photos.yaml
    sources:            # required for history, welcome everywhere
      - { title: The manual page for ls, url: https://... }
```

`{user}` in any text, path or pattern becomes the learner's chosen name. The home folder is `/home/{user}`.

## Mode, owner and time of files

A path in `files` can end in `@` and then a mode, an owner and a time, separated by commas. Every part is optional.

```yaml
files:
  scripts/backup.sh@755: ...                       # mode only
  notes.txt@644,wren,2026-03-11T02:00: ...         # mode, owner and time
  old.log@2025-11-30: ...                          # time only
  /srv/backup/@755,{user}: null                    # a folder that the learner may change
```

- **Mode** is octal. Without it, files are 644 and folders 755.
- **Owner** also becomes the group. Without it, `/home/wren` and everything in it belongs to `wren`, `/tmp/...` to the learner, and the rest of the machine to `root`. An owner set on a folder also covers what is in it, unless an entry says otherwise. As on a real machine, the learner can read other people's files when the mode allows it, but can only create, move or delete things in folders they may write to.
- **Time** is the last change, in UTC, as `YYYY-MM-DD` or `YYYY-MM-DDThh:mm`. Without it, the file was changed when the lesson started. `ls -l` shows the time of day for files changed in the last six months, and the year for older ones, so a fixed date will look different as it gets older.
- Leave the suffix out of `goal`: paths there are plain.

## Goals

All conditions in a goal must hold at once. See `Goal` in `src/game/types.ts` for the full list.

- Lessons may check *how* (`ran: '^ls -a'`), because they teach a specific command.
- Quests check *results* (`files`, `cwd`, `text`), so any correct approach wins.
- A goal must not already be true when its step begins.

The screen is always 16 rows tall, which gives Neovim 14 lines of text. Its width changes with the device, and the tests play every lesson at 76 and at 40 columns.

## Never teach something wrong

This is the most important rule in the project.

- Check every claim against a primary source: the GNU and bash manuals, the man pages, Neovim's own `:help`, or a first-hand account. Blog posts and memory are not enough.
- Every `history` note lists `sources` that support it. Open each link and confirm that it says what you claim.
- Try every command in the real program before you teach it.
- If you can't confirm something, leave it out. Don't soften it with "probably" or "it is said".
- Say when behaviour depends on a setting, a version or the system (GNU and BSD tools differ).
- Don't write "on Ubuntu" or "on Linux" when you mean GNU. The simulator follows GNU coreutils 9.4, as in Ubuntu 24.04. Since 25.10, Ubuntu takes most of these commands from uutils, and since 26.10 all of them ([release notes](https://documentation.ubuntu.com/release-notes/26.10/)).
- Facts are reviewed by someone who did not write them.

## Built on how people remember

These are requirements, and the tests check the first two.

- **Recall.** From the third lesson of a stage, every lesson has at least one step with `recall: [skill ids]`. It needs an earlier command and never names it. Pulling something from memory strengthens it far more than reading it again. Guided mode hides the key for a few seconds on these steps so the learner can try first.
- **Weave.** Every quest after the first stage practises at least three skills from earlier stages, listed in `skills`. Mixing old with new teaches people to choose the right tool, not only to use the one just shown.
- **Fade.** Early steps say what to press. Later steps in the same lesson say only what to achieve.
- **Space.** Bring a skill back after a gap, not in the very next step. The game schedules longer gaps itself.
- **Explain at the right moment.** `why` appears just after success, when the learner is ready for it. Keep `teach` short enough to hold in mind.
- **One new idea at a time.** If a step needs two things nobody has taught, split it.
- **Let mistakes teach.** Where a mistake is common and safe here, let people meet it, such as quitting with unsaved changes.

What each stage must cover is listed in the track's `curriculum.yaml`. See [CURRICULUM.md](CURRICULUM.md).

## The shape of a stage

Every stage has the same shape, so learners always know what comes next. The build fails if a stage breaks these rules.

1. **Story.** Who was here, what is broken, and why it matters now.
2. **Lessons**, in the order someone needs them. Each has 4 to 7 steps, explains `why` after at least half of them, and has a `theory`, a `pitfall` and an `expert` note.
3. **One quest**, last. It has at least 5 tasks, uses skills from at least two thirds of the stage's lessons, and nothing that hasn't been taught.

Inside a lesson: the problem, the idea, try it, vary it, recall something older, combine them.
Inside a quest: look around, find the cause, repair it, check that the repair worked.

## The bar

We teach for depth. A good lesson:

1. Starts from a problem, not from a command.
2. Teaches one idea, in the order someone needs it. Never uses a command that has not been taught yet.
3. Explains why it works that way, so the learner can predict what they have not seen.
4. Has 4 to 7 steps that build: try it, vary it, combine it with what came before.
5. Names the mistake people actually make, in a `pitfall`.
6. Shows how experienced people really use it, in an `expert` note.
7. States history only when it is true and well documented.

Quests give a realistic situation and tasks. They name outcomes, never commands. Each step still needs `keys` and a `hint`, because Guided mode and Tips use them. Later quests combine more earlier skills.

Write plainly: short sentences, everyday words, no hype, no emoji. Wren, the admin who vanished, is "they".

## Only use what we may use

- Write lesson text yourself. Don't copy from manuals, vimtutor, books, Stack Overflow or other courses. Facts are free to use, wording is not. Link to the original instead.
- Photos must be public domain, CC0, CC BY or CC BY-SA, listed in `public/photos/photos.yaml` with the photographer, licence and source page.
- Don't use company logos or brand artwork.
- New packages and fonts must pass `npm run licenses`, which runs on every pull request.
