# Cloudflare

Done once, in the dashboard, in the domain `rstec.dev.br`.

## DNS

`solar` and `solar-api` point to the server, both with the orange cloud (proxied). The API uses a hyphen: Let's
Encrypt gives no certificate to a name with `_`.

## The secret header

Cloudflare adds a secret to each request, and Traefik answers 404 to whoever arrives without it. So nobody goes
around Cloudflare by calling the server directly, and the address of the visitor, which Cloudflare also sends, can
be trusted.

1. Go to **Rules** > **Overview** > **Create rule** > **Request Header Transform Rule**.
2. Choose **Custom filter expression**, and in the expression editor write:

   ```
   http.host in {"solar.rstec.dev.br" "solar-api.rstec.dev.br"}
   ```

3. In **Modify request header**, choose **Set static**, with the name `X-Zenite-Edge` and, as the value, the
   `EDGE_SECRET` of `/opt/zenite/.env`.
4. Deploy the rule.

**Set static** replaces the header when the visitor sends one. The rule exists in the free plan.

## What must stay as it is

| Setting | Value | Why |
|---|---|---|
| **SSL/TLS** > encryption mode | Full | It is what the domain uses, and it also covers the other sites. **Flexible** would make a loop of redirects |
| **Security** > Bot Fight Mode | off | It can stop the phone app and the check at the end of the deploy, which are not browsers |
| **SSL/TLS** > Always Use HTTPS | off | It would also redirect the check of Let's Encrypt. Traefik already redirects to HTTPS |

In the Full mode, Cloudflare accepts any certificate of the server. The site works even if Let's Encrypt fails, with
the one that Traefik creates. **Full (strict)** is safer, but only change to it when every site of the domain has a
valid certificate.

## Check

Before the first deploy, both addresses answer 404: Traefik is there, and Zênite is not yet.

Next: [GitHub](github.md).
