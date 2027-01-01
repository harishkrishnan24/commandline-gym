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

## Next: both tracks, zero to hero

The full list of topics is in each track's `curriculum.yaml`: [Linux](tracks/linux/curriculum.yaml), [Neovim](tracks/neovim/curriculum.yaml). Both are [checked against independent references](docs/CURRICULUM.md), so nothing important is forgotten by accident.

### Linux command line

**Zero**

- [ ] Finding your way (quest: The notes Wren left behind)
- [ ] Working with files (quest: The workshop in /tmp)

**Confident**

- [ ] Pipes and streams (quest: The noisy log)
- [ ] Searching (quest: Every trace of one word)
- [ ] Links and archives (quest: Two names, one file)
- [ ] Permissions and people (quest: The locked drawer)
- [ ] Processes and signals (quest: The runaway process)
- [ ] Making the shell yours (quest: Wren's dotfiles)

**Skilled**

- [ ] Text as data (quest: Ten thousand lines, one table)
- [ ] Writing scripts (quest: The backup that runs itself)
- [ ] Scripts you can trust (quest: The script that deleted too much)
- [ ] Services and logs (quest: Why it did not start)
- [ ] Installing software (quest: One missing library)
- [ ] Disks and filesystems (quest: Disk full)
- [ ] Time and schedules (quest: The silence at 02:00)
- [ ] Other machines (quest: The second machine)

**Hero**

- [ ] Under the hood (quest: The program that lies)
- [ ] Containers from parts (quest: A machine inside the machine)
- [ ] The final repair (quest: It will not boot)

### Neovim

**Zero**

- [ ] Modes (quest: The unfinished letter)
- [ ] Motions (quest: One line that should not be there)

**Confident**

- [ ] The grammar of editing (quest: Wren's half-finished settings)
- [ ] Text objects and Visual mode (quest: Inside the brackets)
- [ ] Fluent typing (quest: Forty lines before breakfast)
- [ ] Search in depth (quest: The needle)
- [ ] The command line inside the editor (quest: Change every host)

**Skilled**

- [ ] Registers, macros and marks (quest: Forty hosts)
- [ ] Nothing is lost (quest: The crash at midnight)
- [ ] Files, windows and tabs (quest: Four files at once)
- [ ] Change a whole project (quest: Rename everywhere)
- [ ] Reading code (quest: A stranger's program)
- [ ] Make it yours (quest: An init.lua from nothing)

**Hero**

- [ ] An editor that understands code (quest: The bug across four files)
- [ ] Use and write plugins (quest: The plugin Wren never finished)
- [ ] One workshop (quest: Log in as root)

## Future tracks

Planned, in this order. Each one starts with a `curriculum.yaml`, checked against the references in [docs/CURRICULUM.md](docs/CURRICULUM.md), before any lesson is written.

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
