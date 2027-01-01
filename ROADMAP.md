# Roadmap

This is the list of what is being built, what comes next, and ideas still waiting for a decision. To suggest something, open a quest or track idea in the issues.

## Now: first playable version

- [ ] Simulated shell, filesystem and Neovim, tested against the real programs
- [ ] Linux command line, stages 1 and 2: finding your way, working with files
- [ ] Neovim, stages 1 and 2: modes, motions
- [ ] One joint quest that needs both
- [ ] Guided, Tips (with reveal answer) and Solo modes
- [ ] Optional theory and history for each lesson
- [ ] Animated world map, progress saved in the browser

## Next: both tracks, zero to expert

### Linux command line

- [ ] Finding your way: paths, listing, help
- [ ] Files: create, copy, move, delete, read
- [ ] Pipes and redirection: sort, uniq, wc, cut, tee
- [ ] Searching: globs, find, grep, regular expressions
- [ ] Permissions and ownership
- [ ] Processes, jobs and signals
- [ ] Environment, PATH, aliases and shell config
- [ ] Text processing: sed, awk, xargs
- [ ] Shell scripting: variables, conditions, loops, functions
- [ ] System work: disks, archives, services, networking, SSH

### Neovim

- [ ] Modes and survival
- [ ] Motions
- [ ] Operators and the grammar of editing
- [ ] Text objects and visual modes
- [ ] Search, substitute and patterns
- [ ] Jumps, marks, registers and macros
- [ ] Ex commands: ranges, `:global`, `:normal`
- [ ] Buffers, windows, tabs and quickfix
- [ ] Configuring Neovim in Lua: options, mappings, autocommands, plugins
- [ ] LSP, diagnostics, completion and Treesitter

## Future tracks

Planned, in this order:

- [ ] Git: commits, branches, merging, rebasing, recovering lost work
- [ ] tmux
- [ ] Networking: addresses, ports, DNS, curl, SSH, finding out why two machines can't talk
- [ ] Docker: images, containers, volumes, networks, Compose
- [ ] Kubernetes
- [ ] Security, from the defender's side: permissions, secrets, SSH keys, reading logs for intrusions, safe practice challenges
- [ ] Typing for programmers

Ideas for later, not yet decided:

- Assembly language
- Punch card programming
- System design challenges
- Regular expressions
- SQL
- Debugging

## Game ideas for later

- Practise on your own code: paste in a file and get drills made from it
- Graduation kit: download the Neovim config and shell aliases you built in the game

## Quest ideas

Add a line here or open an issue. A good quest names a realistic problem, not a command.

- [ ] **The silent backup** (joint): the nightly backup never runs. Find out why in the logs, then fix the config in Neovim.
- [ ] **Disk full** (Linux): something is eating the disk. Find it, prove it, clean it up safely.
- [ ] **The noisy log** (Linux): thousands of lines, one cause. Use pipes to find it.
- [ ] **Forty hosts** (Neovim): turn a messy list into valid config with one macro.
- [ ] **The runaway process** (Linux): find it, stop it, keep it from coming back.
- [ ] **Rename everywhere** (Neovim): change a function across a project with quickfix.
- [ ] **Log in as root** (joint): the finale. No hints, every skill.
