# Authentication

The user logs in with the Solarman e-mail and password. Only `ALLOWED_EMAIL` is accepted; any other is
refused without calling Solarman. The API sends the password to Solarman as SHA-256, as it requires, and
neither stores nor logs it.

## Sessions

- The session token is random, with 256 bits. The database keeps only its SHA-256.
- `client: mobile` receives the token in the response and sends it as `Authorization: Bearer`. The app keeps
  it in `expo-secure-store`.
- `client: web` receives it only in the `zenite_session` cookie, with `HttpOnly`, `Secure` and
  `SameSite=Strict`. Scripts of the page never see it.
- If a request has both, the header wins.
- The session expires together with the Solarman token of that login, after about 60 days. There is no
  automatic renewal.
- Logging out ends only that device.

## When all sessions end

Every session depends on the Solarman token, which a password change invalidates. All of them end when:

- Solarman refuses the stored token;
- someone logs in and the previous token no longer shows the plant, or Solarman does not answer the check.

## When the login fails

`invalid_credentials` also appears when `SOLARMAN_APP_ID` or `SOLARMAN_APP_SECRET` is wrong: Solarman gives
the same answer as for a wrong password. The log has its code. Without a Solarman code, the e-mail was not
`ALLOWED_EMAIL`.

## Protections

- `POST`, `PUT` and `DELETE` with an `Origin` outside `CORS_ALLOWED_ORIGINS` are refused. The list must have
  the address of the web app even when it shares the host with the API.
- The web app and the API must be on the same site, such as `zenite.example.com` and `api.example.com`, or
  `localhost` with different ports. Browsers do not send the cookie otherwise.
- There are at most 5 logins per minute for each address. Behind a proxy, all clients share the limit,
  because the API ignores forwarding headers, which can be forged.
- The log has the method, route, status and duration, never bodies, headers or query strings.
- The Solarman token is stored as plain text. The database has no published port, and an encryption key
  would sit right next to it.
