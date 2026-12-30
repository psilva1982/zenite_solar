# Troubleshooting

## In the workflow

| Message | Cause and solution |
|---|---|
| `Nothing was deployed: this commit does not come from a pull request of develop into main` | A commit went straight to `main`, or came from another branch. Merge `develop` through a pull request |
| `denied`, in **Images** | Run the failed jobs again. The first time an image is sent, GitHub can refuse it while it creates the package. If it happens again, open the package on your profile and, in **Package settings** > **Manage Actions access**, give this repository the role **Write** |
| `has no secret DEPLOY_…` | The [environment](github.md#the-secrets) lacks it, or it was created in the repository with another name |
| `SSH failed: the server is not the one in DEPLOY_KNOWN_HOSTS` | `DEPLOY_HOST` is not written [as in that secret](github.md#the-secrets), or something else was stored in it. If both are right, the key of the server changed: if you did not reinstall it, find out why before storing the new one |
| `SSH failed: the server refused DEPLOY_SSH_KEY for the user deploy` | Compare the line of [`authorized_keys`](server.md#the-user-and-the-folder) and the permissions with the guide |
| `SSH failed: the server did not answer` | Wrong address or port, or a firewall. It must accept any address |
| `The files on the server are not the ones of this version` | [Update them](operations.md#update-the-files-of-the-server) and run the failed jobs again |
| `The server has no .env` | [Create it](server.md#the-files) |
| `Cannot download the images. Are they public?` | In [the first release](releases.md#the-first-one), they may be private. Later, `deploy.log` has the reason. A required variable missing in `.env` also stops here |
| `The migration failed` | The version of before is still running. `deploy.log` has the error. An invalid value in `.env` also stops here |
| `did not become healthy` | See `deploy.log` and the [logs of the API](operations.md#read-the-logs) |
| `Another deploy is running` | Wait for it, and run the failed jobs again |
| `Cloudflare answered … with a challenge` | Turn [Bot Fight Mode](cloudflare.md#what-must-stay-as-it-is) off. The new version is already running |
| `The new version is running, but visitors do not reach it` | Look for the number in the table below |

## In the browser

| What appears | Cause and solution |
|---|---|
| 404 in both addresses | Traefik did not get the header. Compare the [rule of Cloudflare](cloudflare.md#the-secret-header) with `EDGE_SECRET` |
| 404 in only one | Its container is not healthy, or started seconds ago. See `docker ps` on the server |
| 502 or 504 | Traefik does not reach the container. It must be in `traefik_public`: `sudo docker network inspect traefik_public` |
| 521 or 522 | Cloudflare does not reach the server: Traefik is stopped, or a firewall closes the port 443 |
| 525 or 526 | The certificate. The mode must be [Full](cloudflare.md#what-must-stay-as-it-is), or every site needs a valid one |
| 1016 | The DNS record points to a name that does not exist |
| Too many redirects | The mode of Cloudflare is Flexible. Change it to Full |
| "Muitas senhas erradas. Tente de novo em uma hora." | The [block of the login](operations.md#unblock-a-login) |
| "Muitas tentativas. Espere um minuto." | More than 5 logins in a minute from the same address |
| "E-mail ou senha incorretos." with the right password | [Other causes](../api/authentication.md#when-the-login-fails). Look for a `$` without single quotes in `.env` |
| 429 without any of these texts | The general limit of Traefik, which all visitors share |

## The certificate is not of Let's Encrypt

The site works anyway in the Full mode. The log of Traefik has the reason. The usual one is Always Use HTTPS turned
on in Cloudflare, which redirects the check before it reaches Traefik. Let's Encrypt accepts 5 failures per hour
for each name: fix it before trying again.
