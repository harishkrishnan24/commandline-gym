# Commandline gym

Learn the command line by playing it. Commandline gym is a free, open source adventure that takes you from zero to expert in Neovim and the Linux command line, in your browser.

You inherit a failing machine from Wren, an admin who vanished. Each directory is a region to repair. Lessons teach you a few commands at a time, then quests ask you to combine everything you have learned so far.

**Status:** early development. The first playable version will have the first two stages of each track and one joint quest. Nothing is playable yet.

## How it will work

- **Learn, then prove it.** Interactive lessons come first. Quests follow, and later quests need many earlier commands.
- **Help when you want it.** Guided shows you each key, Tips gives hints and can reveal the answer, and Solo leaves you to it.
- **Optional depth.** Each lesson has the theory behind it, and the history where that is interesting.
- **Checked against the real thing.** The browser runs a simulated shell and Neovim. Lessons are tested against real bash and real Neovim.
- **Yours.** No account. Progress stays in your browser.

See the [roadmap](ROADMAP.md) for what is planned, including future tracks.

## Run it yourself

With [mise](https://mise.jdx.dev) installed:

```sh
mise install && mise run setup && mise run dev
```

## Contributing

Corrections, lessons, quests and ideas are all welcome. A lesson is one YAML file, so you don't need to write code. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
