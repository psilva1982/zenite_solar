# GitHub

Done once, in the **Settings** of the repository.

## The environment

1. **Environments** > **New environment**, with the name `production`.
2. In **Deployment branches and tags**, choose **Selected branches and tags** and add only `main`. No other branch
   can read the secrets then.

## The secrets

They go in the environment, not in the repository:

| Secret | Content |
|---|---|
| `DEPLOY_HOST` | Address of the server, as an IP. GitHub hides it in the logs only in the exact form it has here |
| `DEPLOY_PORT` | Port of SSH. Leave it out if it is 22 |
| `DEPLOY_SSH_KEY` | The whole content of `~/.ssh/zenite-deploy`, the private key |
| `DEPLOY_KNOWN_HOSTS` | The key of the server, so that nobody takes its place |

With the GitHub CLI, on your computer, from the root of the repository. The first two ask for the value, so it does
not stay in the history of the terminal:

```sh
gh secret set DEPLOY_HOST --env production
gh secret set DEPLOY_PORT --env production   # only if it is not 22
gh secret set DEPLOY_SSH_KEY --env production < ~/.ssh/zenite-deploy
ssh-keyscan -t ed25519 -p 22 <server> 2>/dev/null > ~/.ssh/zenite-known-hosts
ssh-keygen -lf ~/.ssh/zenite-known-hosts
```

Write `<server>` exactly as in `DEPLOY_HOST`, and use the port of `DEPLOY_PORT`. SSH looks for that same text in the
file: with a name in one and the IP in the other, it refuses the server.

The last command shows a fingerprint. On the server, this one must show the same:

```sh
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

If they are equal, store it and delete the files. The server and GitHub have the only copies then:

```sh
gh secret set DEPLOY_KNOWN_HOSTS --env production < ~/.ssh/zenite-known-hosts
rm ~/.ssh/zenite-known-hosts ~/.ssh/zenite-deploy ~/.ssh/zenite-deploy.pub
```

GitHub hides the value of a secret everywhere in the logs. This is why the user, which is always `deploy`, is not one:
the messages would lose that word.

## The rule of `main`

In **Rules** > **Rulesets** > **New branch ruleset**, for the branch `main`, with the enforcement active:

- **Restrict deletions** and **Block force pushes**;
- **Require a pull request before merging**, with no approval, because there is only one person here;
- **Require status checks to pass**: `Lint and types`, `Tests` and `Web app`. They only appear in the search after
  they run once, in the first pull request into `main`.

The workflow does not depend on this rule: a commit that does not come from a merged pull request of `develop` is
not deployed. The rule avoids accidents.

Next: the [first release](releases.md#the-first-one).
