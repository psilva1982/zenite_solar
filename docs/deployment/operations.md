# Operations

On the server, with a user that has `sudo`. Everything is in `/opt/zenite`.

## Go back to an earlier version

```sh
sudo cat /opt/zenite/releases                               # the last three, and the last line is running
sudo -u deploy /opt/zenite/deploy.sh rollback               # the one before
sudo -u deploy /opt/zenite/deploy.sh rollback <commit>      # another one of the list
```

Using `rollback` twice returns to the version that you left. To go further back, choose the commit.

It does not undo migrations, which is why they [must work with the previous version](../api/database.md#changing-the-schema).
The next merge into `main` deploys the newest version again.

## Read the logs

```sh
sudo tail -n 50 /opt/zenite/deploy.log                      # releases, with the output of Docker
sudo docker logs --tail 50 zenite-production-zenite-api-1   # API, one JSON object per line
sudo docker ps --filter name=zenite-production              # what is running, and if it is healthy
```

For the notices, see [what went out](../api/notices.md#see-what-went-out).

## Change a secret

Edit `/opt/zenite/.env` with `sudo -u deploy nano`, and then start the same version again, to use the new values:

```sh
sudo -u deploy /opt/zenite/deploy.sh rollback "$(sudo tail -n 1 /opt/zenite/releases)"
```

| Secret | What else to do |
|---|---|
| `SOLARMAN_APP_ID`, `SOLARMAN_APP_SECRET`, `ALLOWED_EMAIL` | Nothing |
| `EDGE_SECRET` | Put the same value in the [rule of Cloudflare](cloudflare.md#the-secret-header). The site answers 404 while the two are different |
| `POSTGRES_PASSWORD` | Before starting again, change it in the database, with the command below. It only reads the variable when it is created |
| Key of GitHub Actions | [Create another one](server.md#the-key-of-github-actions), replace the line of `authorized_keys` and the secret `DEPLOY_SSH_KEY` |
| Key of the server | Store [`DEPLOY_KNOWN_HOSTS`](github.md#the-secrets) again |

```sh
sudo docker exec -it zenite-production-zenite-db-1 psql -U zenite -c '\password'
```

## Update the files of the server

When `deploy/compose.yaml` or `deploy/deploy.sh` changes, the release stops before touching anything, with `The files
on the server are not the ones of this version`. It is on purpose: whoever stole the key of GitHub could otherwise
change what runs on the server.

On your computer, in the commit that is in `main`:

```sh
scp deploy/compose.yaml deploy/deploy.sh <admin>@<server>:/tmp/
```

On the server:

```sh
cd /tmp
sudo install -o deploy -g deploy -m 755 deploy.sh /opt/zenite/deploy.sh
sudo install -o deploy -g deploy -m 644 compose.yaml /opt/zenite/compose.yaml
rm deploy.sh compose.yaml
```

Then choose **Re-run failed jobs** in the workflow.

## Unblock a login

Ten wrong passwords in an hour [block the address](../api/authentication.md#protections) for an hour. The count is in
memory, so starting the API again clears it:

```sh
sudo docker restart zenite-production-zenite-api-1
```
