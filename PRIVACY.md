# Privacy

Genetics Inc. and its helper do not transfer any information to other
networked systems.

The helper reads the memory of the running game Planet Zoo 2 (read-only) to
find the colour genes of animals, and writes them into a text block that the
Genetics Inc. mod reserves for it. It never changes any other game value. Its
own files (log, settings, cache) stay in `Documents\GeneticsInc` on your
computer.

The helper exe is not code-signed. Release builds come from the GitHub Actions
workflow [`helper.yml`](.github/workflows/helper.yml), built from this
repository, never on a developer's computer.
