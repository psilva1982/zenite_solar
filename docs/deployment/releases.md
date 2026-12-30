# Releases

Open a pull request from `develop` into `main` and merge it with **Create a merge commit**. With the other two
methods the branches stop having the same commits, and the next pull requests repeat old changes. The checks already run in the pull request, without
deploying anything. After the merge, follow the workflow **Deploy** in the **Actions** tab, or with `gh run watch`.

## What the workflow does

| Job | What it does |
|---|---|
| Comes from develop | Asks GitHub for the pull request of the commit. If it is not a merged one of `develop` into `main`, the workflow ends there, says why and deploys nothing |
| Checks | Lint, types, tests and the build of the web panel |
| Images | Builds both images, checks what the one of the panel serves, and sends them to `ghcr.io`, with the commit as the only tag |
| Deploy | Asks the server for that commit, and then checks both public addresses |

One deploy runs at a time, and is never cancelled in the middle.

## What the server does

[`deploy.sh`](../../deploy/deploy.sh) receives the commit and a fingerprint of `compose.yaml` and `deploy.sh`:

1. refuses if the files of the server are not the ones of that commit ([how to update them](operations.md#update-the-files-of-the-server));
2. downloads the images;
3. applies the migrations;
4. starts the new version and waits until it is healthy;
5. keeps the last three versions, and deletes the older images of Zênite.

If the step 2 or 3 fails, the version that was running is not touched. If the step 4 fails, the previous version
comes back by itself. In both cases the workflow ends in red.

The site is out for 3 to 7 seconds in each release, measured in a rehearsal: Docker replaces the containers, and
Traefik takes about 2 seconds to notice the new ones. A tab that was open during the release may need a reload.

## The first one

Prepare the [server](server.md), [Cloudflare](cloudflare.md) and [GitHub](github.md) before.

1. Merge `develop` into `main`. The jobs until **Images** must pass.
2. **Deploy** fails with `Cannot download the images. Are they public?`. This is expected: GitHub creates the
   images as private.
3. On your GitHub profile, in **Packages**, open `zenite-api` and then `zenite-web`. In each one, go to **Package
   settings** > **Change visibility** > **Public**. They cannot be private again, and have nothing secret: the
   code is already public.
4. Back in the workflow, choose **Re-run failed jobs**.

Then check what only the real server proves:

- the login works on <https://solar.rstec.dev.br>, from the computer and from the phone;
- calling the server directly gives 404, because the secret header is missing:

  ```sh
  curl -k -o /dev/null -w '%{http_code}\n' --resolve solar-api.rstec.dev.br:443:<server> \
    https://solar-api.rstec.dev.br/healthz
  ```

- Traefik has a certificate of Let's Encrypt, and not its own:

  ```sh
  openssl s_client -connect <server>:443 -servername solar.rstec.dev.br </dev/null 2>/dev/null \
    | openssl x509 -noout -issuer
  ```

- the log of the workflow has no address of the server.

**Not checked yet**, because there was no real release until 2026-12-30: SSH from GitHub, the rule of Cloudflare
and the certificate. Everything else ran in a rehearsal, with the same version and configuration of Traefik.
