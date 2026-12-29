# Solarman

Official documentation: <https://doc.solarmanpv.com/en/Documentation%20and%20Quick%20Guide>. There is no
OpenAPI file, so `internal/adapter/solarman` is written by hand and covers only what the API uses.

| Data | Endpoint |
|---|---|
| Login | `/account/v1.0/token` |
| Plant, current power, collector state | `/station/v1.0/list` |
| Devices, only in the first login | `/station/v1.0/device` |
| Power curve and energy | `/station/v1.0/history` |
| Inverter measurements | `/device/v1.0/currentData` |
| Alerts | `/station/v1.0/alertV2` |

Each attempt has a limit of 10 seconds. There is one new attempt, only for network failures and 5xx.

## Traps

- Errors arrive with HTTP 200 and `success: false`. The `code` field tells what happened.
- The daily history accepts at most 30 days per call, so months of 31 days take two.
- Device states have different numbers in `/station/v1.0/device` and in `/device/v1.0/currentData`.
- The collector type may be spelled `C0LLECTOR`, with a zero.
- Instants are Unix seconds, sometimes as text and sometimes with decimals.
- The alert list is disabled by default. Solarman must enable it for the App ID (capability S13). Until
  then the API answers `available: false` and tries again every 6 hours.

## Unconfirmed

These follow the documentation and still need the real responses of this plant:

- `generationPower` is in W.
- The fields of the token response.
- The values of `networkStatus`: `NORMAL` is read as online and `ALL_OFFLINE` as offline.
- The keys of the inverter measurements, which depend on the model. Unknown keys become `null`.
- The numbers of the alert levels.
- Whether the alert list accepts more than 30 days. The API asks for up to 62.

## Recording real responses

`probe` logs in, calls each endpoint once and writes the responses without the token, e-mail, serial
numbers, address and coordinates. With the [variables](../development/environment.md) exported, run in
`apps/api`:

```sh
go run ./cmd/api probe -out internal/adapter/solarman/testdata/recorded
```

It asks for the Solarman password without showing it. Review the files before committing them.

Do this before the first login. If `generationPower` turns out to be in another unit, the curves already
stored stay wrong: after fixing the code, run `TRUNCATE power_curves, power_samples` in the database.
