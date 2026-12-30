# Server

Done once. Replace `<server>` with the address of the server and `<admin>` with your user, which has `sudo`.

## Requirements

- `uname -m` answers `x86_64`. The images are built only for it.
- Docker with Compose v2: `docker compose version`.
- [traefik-router](https://github.com/psilva1982/traefik-router) running, with the network `traefik_public`.
- SSH open to any address, because the machines of GitHub have no fixed one.

## The key of GitHub Actions

On your computer, outside the repository, which is public. It must have no password, because nobody is there to type it:

```sh
ssh-keygen -t ed25519 -N '' -C github-actions -f ~/.ssh/zenite-deploy
```

## The user and the folder

On the server:

```sh
sudo adduser --disabled-password --gecos '' deploy
sudo usermod -aG docker deploy
sudo install -d -o deploy -g deploy -m 700 /home/deploy/.ssh
sudo install -d -o deploy -g deploy -m 750 /opt/zenite
sudo -u deploy nano /home/deploy/.ssh/authorized_keys
sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

The file has a single line, with the content of `~/.ssh/zenite-deploy.pub` at the end:

```
command="/opt/zenite/deploy.sh",restrict ssh-ed25519 AAAA... github-actions
```

With it, this key can only ask for a deploy. It opens no terminal, copies no file and makes no tunnel. Whoever is
in the group `docker` can do anything on the server, so give this user no other key and no password.

## The files

From the root of the repository, on your computer:

```sh
scp deploy/compose.yaml deploy/deploy.sh deploy/.env.example <admin>@<server>:/tmp/
```

On the server:

```sh
cd /tmp
sudo install -o deploy -g deploy -m 755 deploy.sh /opt/zenite/deploy.sh
sudo install -o deploy -g deploy -m 644 compose.yaml /opt/zenite/compose.yaml
sudo install -o deploy -g deploy -m 600 .env.example /opt/zenite/.env
rm deploy.sh compose.yaml .env.example
sudo -u deploy nano /opt/zenite/.env
```

Fill in the five required values. Create `POSTGRES_PASSWORD` and `EDGE_SECRET` with `openssl rand -hex 32`, one for
each. A value with `$` goes between single quotes. The optional ones are in
[Environment](../development/environment.md#api).

## Check

On your computer. The answer must be `This key can only deploy.`:

```sh
ssh -i ~/.ssh/zenite-deploy -o IdentitiesOnly=yes deploy@<server> hello
```

If it is `hello: command not found`, the line of `authorized_keys` does not start with `command=`, and the key opens a
terminal. Correct it before you go on.

Next: [Cloudflare](cloudflare.md).
