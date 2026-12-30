# State and session

There is no state library. Data from the API lives in TanStack Query, only in memory. The rest is state of a
screen, or the address of the page. The apps write nothing to the device except, on the phone, the token and the two
marks of the [notices](#notices), all in `expo-secure-store`.

## Reading data

| Rule | Value |
|---|---|
| Data considered fresh when changing screens | 1 minute |
| Reads again by itself, with the app or the tab in view | At the interval of Settings: 5, 10 or 15 minutes |
| Reads again when coming back to the app or to the tab | If it is no longer fresh |
| Keeps the numbers of a screen that was left | 1 hour |
| Retries by itself | Once, and only a read without an answer from the server |

"Atualizar" on the web, pulling down on the phone and "Tentar de novo" read everything on the screen at once.
None of this goes to Solarman more than the [cache of the API](../architecture/quota-and-cache.md) allows.
In the history, only the current period is read again by itself.

### Changing the period

`useGenerationView` separates what is chosen from what is read. Only the period where the arrows stop is asked for,
after half a second. The chosen one is only looked up in memory, so a period already seen shows at once.

While the data of a period is on its way, the screen gets an outline (`generation-outline.ts`): the shape of the
period before, without numbers, labels or anything to open. The bars go down to the line and the cards keep their
size, but nothing of one period is ever under the title of another.

## Checking the answers

Orval generates the calls, the types and the Zod schemas, but the calls do not check what arrives. The
repositories of `core` do, with those schemas. An answer that breaks the contract becomes "Esta versão do
Zênite não combina com a do servidor". See [ADR 0005](../architecture/decisions/0005-validate-responses-in-repositories.md).

`AppError` is the only error that leaves a repository. It carries a code, never the request, which may have
the password.

## Session

`SessionProvider`, of `core`, has the status, `signIn`, `signOut` and `retry`. Each session has its own
`QueryClient`: its data disappears when it ends.

| | Web | Mobile |
|---|---|---|
| Where it is | `HttpOnly` cookie, which the page cannot read | Token in `expo-secure-store` |
| When opening | Asks the server | Reads the token, without waiting for the network |
| Leaving without the server | Refuses, because only the server deletes the cookie | Leaves, after at most 5 seconds |

A 401 in any call returns to the login, with the reason. The password is never stored.

## Notices

`apps/mobile/src/notices` registers the phone for the [notices](../api/notices.md), each time the app opens with a
session. A failure shows nothing, and the next opening tries again.

- **Permission:** Android 13 and newer ask, once, after the login. An app that never asked and one that was refused get the
  same answer, `denied`, so the app remembers that the person answered. Closing the question counts as an answer. To get
  the notices later, turn them on in the settings of the phone, and then close and open the app. Before Android 13 there
  is no question, and the notices start turned on.
- **Types:** "Produção do dia", "Resumo do mês" and "Acesso ao Zênite" can be turned off one by one in Android.
- **Leaving** removes the phone from the server and erases its address in Firebase, in case the server does not answer.
  Both need the network. Without it, the notices go on until the app is opened once with network. If the network
  comes back with the login on the screen, that only counts at the next opening.

## Failures

`packages/core/src/services/situation.ts` decides the single notice of the screens, in this order: server
without an answer, server with an error, Solarman without an answer, quota used up, collector silent.

- With numbers in memory, they stay on the screen with the notice and the time of the last reading.
- On coming back to the app after more than 20 minutes, the numbers in memory are not of now. Until the new ones
  arrive, the state is "Atualizando" and the cards say from when they are. There is no notice, because nothing failed.
- When only one block could not be updated, its own card says from when it is.
- Without them, the text of the error takes their place, with "Tentar de novo". A failure is never a zero:
  an unknown value is "—".
- A failure of one block does not take the others from the screen.
- After 10 seconds of waiting, "Está demorando mais que o normal." shows up.
