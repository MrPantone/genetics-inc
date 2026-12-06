# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/),
certificate by [SignPath Foundation](https://signpath.org/).

Only `GeneticsInc-Helper.exe` is signed. It is built from this repository by
the GitHub Actions workflow [`helper.yml`](.github/workflows/helper.yml), never
on a developer's computer, and only release builds from a `helper-v*` tag are
signed with the release policy.

## Team

- Committers and reviewers: [MrPantone](https://github.com/MrPantone)
- Approvers (release signing): [MrPantone](https://github.com/MrPantone)

## Privacy

This program will not transfer any information to other networked systems.

It reads the memory of the running game Planet Zoo 2 (read-only) to find the
colour genes of animals, and writes them into a text block that the Genetics
Inc. mod reserves for it. It never changes any other game value. Its own files
(log, settings, cache) stay in `Documents\GeneticsInc` on your computer.
