# 0009: Trust the edge for the address of the visitor

Accepted on 2026-12-30.

## Context

On the internet, the login attracts robots. To block who gets the password wrong too many times, the API needs the
address of each visitor. Behind Cloudflare and Traefik, every connection comes from Traefik, and any header can be
forged by whoever calls the server directly.

## Decision

Cloudflare adds the header `X-Zenite-Edge`, with a secret, to each request of our domain. The rule of Traefik demands it,
and answers 404 without it. Only then the API reads the visitor from `CF-Connecting-IP`, the header named in
`CLIENT_IP_HEADER`. Without this variable, as in development, it uses the address of the connection.

Ten wrong passwords in an hour block the address for an hour. The count is in memory and has a maximum size.

## Alternatives

- **Accept only the addresses of Cloudflare:** they belong to all of its customers, so another one could send a forged
  `CF-Connecting-IP`. The list would also need updates.
- **`X-Forwarded-For`:** the visitor chooses its beginning, and Traefik would have to trust Cloudflare for all the sites.
- **Block the account instead of the address:** anybody could lock the owner out.

## Consequences

- Going around Cloudflare leads nowhere, and the secret must be the same in two places.
- An attack from many addresses only meets the limit of each one. Solarman itself has a public login, so Zênite does
  not make guessing easier.
- Another container in the network of Traefik reaches the API without passing through the rule, and could forge the address. It would
  have to be a site of the same server, already broken into.
- Starting the API again forgives everybody.
