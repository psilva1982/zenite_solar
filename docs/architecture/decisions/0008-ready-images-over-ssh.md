# 0008: Ready images, started over SSH

Accepted on 2026-12-30.

## Context

The API and the web panel run on a single server of the owner, behind a Traefik shared with other sites. A merge of
`develop` into `main` must deploy them, and nothing else. The repository and the logs of GitHub Actions are public.

## Decision

GitHub Actions checks the code, builds the images and sends them to `ghcr.io`, public and tagged with the commit. Then
it calls `deploy.sh` on the server over SSH, with a key that can only ask for a deploy. The script downloads the
images, migrates, starts, and goes back by itself when the new version is not healthy.

The files that decide what runs, `compose.yaml` and `deploy.sh`, are copied by hand. The workflow only sends their
fingerprint, and the script refuses when it is different.

## Alternatives

- **Build on the server:** no registry, but each release uses the memory and the processor of the other sites, and
  going back takes a new build.
- **Send the images over SSH:** nothing becomes public, but each release sends everything again, and keeping versions
  is up to us.
- **A runner of GitHub on the server:** in a public repository, the pull request of a stranger could run code there.

## Consequences

- The server only runs what passed in the checks, and going back takes seconds.
- Whoever steals the key can deploy an image that already exists, and nothing else.
- A change in the files of the server needs a manual step, and the release stops until it is done.
- A migration must work with the previous version of the code, because going back does not undo it.
- There are a few seconds without an answer in each release. For one house, two copies of each service are not worth it.
