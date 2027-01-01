# Contributing

Thank you for helping people learn. You don't need to be an expert: fixing one confusing sentence is a real contribution.

## Set up

1. Install [mise](https://mise.jdx.dev). It installs the right Node and Neovim versions for this project.
2. Run:

```sh
mise install
mise run setup
mise run dev      # http://localhost:5173
```

Before you send a change, run `mise run check`. It runs everything CI runs: types, tests, the comparison with real bash and Neovim, licences and the build.

## What you can do

| You want to | Start here |
| --- | --- |
| Report something wrong in a lesson | [Open an issue](https://github.com/harishkrishnan24/commandline-gym/issues/new/choose) with a link to a source. These come first. |
| Write or improve a lesson or quest | [docs/LESSONS.md](docs/LESSONS.md). A lesson is one YAML file, no code needed. |
| Plan a new track | [docs/CURRICULUM.md](docs/CURRICULUM.md). Start with what it must cover. |
| Suggest a track or quest | [ROADMAP.md](ROADMAP.md), then open an idea |
| Work on the app, the simulator or a theme | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |

## Three rules

1. **Never teach something wrong.** Check every claim against a primary source and try every command for real. If you can't confirm it, leave it out.
2. **Only use what we may use.** Write your own words. Photos, fonts and packages need a licence that allows this use, and credit where it asks for it.
3. **Keep the simulator honest.** If it behaves differently from real bash or Neovim, that is a bug. Add the case to `scripts/conformance-*.ts` with your fix.

By contributing you agree that your work is released under the [MIT licence](LICENSE).
