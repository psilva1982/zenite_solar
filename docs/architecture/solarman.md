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

- The keys of the inverter measurements depend on the model, and unknown keys become `null`. This plant
  sends the frequency in `A_Fo1` and the temperature in `T_AC_RDT1`; the documentation has `PG_F1`.
- The inverter reports -100 °C for a temperature sensor that it does not have.
- The years do not add up to the counter of the inverter (`Et_ge0`). On 2026-12-29 they were 12148.4 kWh
  and 12310.6 kWh. The Solarman app shows the counter, and so does the API. See
  [calculations](api-layers.md#calculations).

## Confirmed with real responses

`recorded_test.go` reads the responses that the plant gave on 2026-12-29. `generationPower` is in W: the
area under the curve of a day matches the energy that Solarman reports for it. The token fields, the
history formats and the inverter keys are also confirmed.

## Unconfirmed

- The values of `networkStatus` other than `NORMAL`. `ALL_OFFLINE` is read as offline, as documented.
- The numbers of the alert levels, and whether the alert list accepts more than 30 days (the API asks for
  up to 62). Both depend on Solarman enabling the list.

## Recording real responses

`probe` logs in, calls each endpoint once and writes the responses without the token, e-mail, serial
numbers, address and coordinates. With the [variables](../development/environment.md) exported, run in
`apps/api`:

```sh
go run ./cmd/api probe -out internal/adapter/solarman/testdata/recorded
```

It asks for the Solarman password without showing it. Review the files before committing them.

Do it again after replacing the inverter, because another model may use other keys.
