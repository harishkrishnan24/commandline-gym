# Curriculum: zero to hero, with nothing important missing

Nobody can judge from memory whether a track is complete. So every track is compared with independent references, and **the build fails** if something in them has been forgotten. This applies to every track, including future ones.

## How it works

Each track has a `tracks/<track>/curriculum.yaml`:

- **references** list the sections (and sometimes the commands) of sources that are independent of us, such as an official manual or a published exam outline.
- **stages** run through four levels: `zero`, `confident`, `skilled`, `hero`. Each topic says which reference sections it covers.
- **left_out** names what we don't teach, and why. Leaving something out is fine. Forgetting it is not.

The build checks that:

1. every reference section and command is either taught or left out with a reason, never both
2. levels only go up, starting at `zero` and ending at `hero`
3. when a stage has lessons, each of its topics names the skills that teach it, and a lesson really does teach each one

References tell us what to cover. They don't give us wording: we write our own lessons.

## Starting a new track

1. Choose at least one reference that is independent and maintained. Prefer official manuals and published exam outlines.
2. Write `curriculum.yaml` first, with no lessons. The build checks it straight away.
3. Assume the learner knows nothing in the first stage. By the last one they should solve unfamiliar problems without help.
4. Add what the references miss: tools people use every day that no manual covers.
5. Ask someone who works with the topic to review the list before lessons are written.

## References to compare with

| Track | Compare with |
| --- | --- |
| Linux command line | [Bash Reference Manual](https://tiswww.case.edu/php/chet/bash/bashref.html), [LPIC-1 objectives](https://wiki.lpi.org/wiki/LPIC-1_Objectives_V5.0) |
| Neovim | [User manual](https://neovim.io/doc/user/usr_toc.html), [reference manual](https://neovim.io/doc/user/) |
| Git | [Pro Git](https://git-scm.com/book/en/v2), [command reference](https://git-scm.com/docs) |
| tmux | [tmux(1)](https://man.openbsd.org/tmux.1) |
| Networking | LPIC-1 topics 109 and 110, [RFC 1122](https://www.rfc-editor.org/rfc/rfc1122) |
| Docker | [Docker reference](https://docs.docker.com/reference/) |
| Kubernetes | [CNCF exam curricula](https://github.com/cncf/curriculum) (CKA, CKAD, CKS), [documentation](https://kubernetes.io/docs/home/) |
| Security | [LPI Security Essentials](https://wiki.lpi.org/wiki/Security_Essentials_Objectives_V1.0), [NIST SP 800-123](https://csrc.nist.gov/pubs/sp/800/123/final), [OWASP Top 10](https://owasp.org/www-project-top-ten/) |
| Typing for programmers | To be decided when the track is planned |
