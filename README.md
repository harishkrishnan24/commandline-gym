# Commandline gym

Learn the command line by playing it. Commandline gym is a free, open source adventure that takes you from zero to expert in Neovim and the Linux command line, in your browser.

You inherit a failing machine from Wren, an admin who vanished. Each directory is a region to repair. Lessons teach you a few commands at a time, then quests ask you to combine everything you have learned so far.

**[Play it in your browser](https://harishkrishnan24.github.io/commandline-gym/)**

**Status:** first playable version. It has the first two stages of each track and one joint quest: 33 lessons and quests in all. The rest of the road from zero to hero is in the [roadmap](ROADMAP.md).

## How it works

- **Learn, then prove it.** Interactive lessons come first. Quests follow, and later quests need many earlier commands.
- **Help when you want it.** Guided shows you each key, Tips gives hints and can reveal the answer, and Solo leaves you to it.
- **Optional depth.** Each lesson has the theory behind it, and the history where that is interesting.
- **Checked against the real thing.** The browser runs a simulated shell and a simulated Neovim. Automatic tests compare both with the real programs, and play through every lesson.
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
