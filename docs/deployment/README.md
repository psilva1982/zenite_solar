# Deployment

Merging `develop` into `main` puts the API and the web panel on the internet. Nothing else does.

| Address | What is there |
|---|---|
| <https://solar.rstec.dev.br> | Web panel |
| <https://solar-api.rstec.dev.br> | API |

```
visitor ──> Cloudflare ──> Traefik ──┬──> web panel (nginx)
            adds the       checks    └──> API ──> PostgreSQL
            secret header  the header
```

## Prepare once, in this order

1. [Server](server.md): the user, the key, the files and the secrets
2. [Cloudflare](cloudflare.md): the DNS records and the header that proves where a request came from
3. [GitHub](github.md): the environment, its secrets and the rule of `main`

## Every day

- [Releases](releases.md): what happens after the merge, and what is different in the first one
- [Operations](operations.md): go back to an earlier version, read logs, change secrets, update the files of the server
- [Troubleshooting](troubleshooting.md): from the message or the error to the cause

## What is public

The repository, the images and the logs of GitHub Actions are open to everybody. Never put in any of them a
password, a key, the address of the server or data of the house. The secrets live in two places:

- in `/opt/zenite/.env`, on the server: the ones of the API, of the database and of the edge;
- in the environment `production`, on GitHub: only what is needed to reach the server.

## Why it is like this

- [0008](../architecture/decisions/0008-ready-images-over-ssh.md): ready images, and a key that can only deploy
- [0009](../architecture/decisions/0009-trust-the-edge-for-the-visitor-address.md): how the API knows the address of
  the visitor
