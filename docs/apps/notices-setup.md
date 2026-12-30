# Preparing the notices

What the owner does once, so that the [notices](../api/notices.md) reach the Android app. It takes a Google account and
an account in [expo.dev](https://expo.dev).

| File | Secret? | Where it stays |
|---|---|---|
| `google-services.json` | No, but this repository is public | `apps/mobile`, where Git ignores it |
| Key of the service account, `…-firebase-adminsdk-….json` | **Yes**: it opens the whole project in Firebase | Expo. Never in the folder of the project |

## 1. The project in Expo

1. In expo.dev, create a project and copy its ID.
2. It goes in `EXPO_PROJECT_ID`, in `apps/mobile/app.config.ts`. It is public, and the one of this project is already
   there: change it only to use another account.

## 2. The project in Firebase

1. In the [Firebase console](https://console.firebase.google.com), create a project. It does not need Google Analytics.
2. Click **Add app** and choose Android. In **Android package name**, type `dev.psilva1982.zenite`. Click **Register app**
   and skip the rest.
3. Do the same with `dev.psilva1982.zenite.dev`, which is "Zênite Dev".
4. Only now, with the two apps created, open **Project settings** > **Your apps** and click **Download
   google-services.json**. One file has both.
5. Save it as `apps/mobile/google-services.json`, without a `(1)` in the name.

## 3. The app on the phone

1. The server must already have a [release](../deployment/releases.md) with the notices. Without it, "Zênite" cannot
   register the phone. "Zênite Dev" uses the API of the computer.
2. Install by the cable, even if the app is already there: [Install on the phone](builds.md#install-on-the-phone).
   "Zênite Dev" is `pnpm android:dev`, with the [API of the computer and its address](../development/setup.md#run-the-apps)
   ready.
3. Open the app and log in if it asks. On Android 13 and newer, accept the notices: the app asks only once. Older versions
   do not ask, and the notices are already on.

## 4. The key of Firebase, in Expo

1. In the Firebase console, **Settings** > **Service accounts** > **Generate new private key** > **Generate key**. Save the
   file outside the folder of the project.
2. In expo.dev, open the project, **Project settings** > **Credentials** > **Android** > **Add application identifier**, and
   type `dev.psilva1982.zenite`.
3. The page asks for an **Android upload keystore**. The notices do not use it, so send the debug one, which is public.
   In the root of the repository, copy it with the extension that the page accepts:

   ```sh
   cp apps/mobile/android/app/debug.keystore ~/zenite-debug.jks   # section 3 created the original
   ```

   Password of the keystore: `android`. Alias: `androiddebugkey`. Password of the key: `android`.
4. Leave **Google Service Account Key (optional)** empty. That one is for Google Play.
5. With the identifier created, open it: **Service credentials** > **FCM V1 service account key** > **Add a service account
   key**. In **Upload new key**, send the file of the item 1, and click **Save**.
6. Repeat the items 2 to 5 with `dev.psilva1982.zenite.dev` and the same key.
7. Delete the file of the key, or keep it with your passwords. Firebase can generate another.

The debug keystore is not good for Google Play: to publish there, replace it.

## Problems

The codes are in the [log of the API](../api/notices.md#see-what-went-out).

| What appears | Cause and solution |
|---|---|
| `O arquivo google-services.json não existe` or `não tem o aplicativo`, when installing | Do [section 2](#2-the-project-in-firebase). The second one: the file is from before the other app was created |
| `InvalidCredentials` | The key is missing in that identifier, or was revoked. Do [section 4](#4-the-key-of-firebase-in-expo) |
| `MismatchSenderId` | The key and `google-services.json` are of different projects. Get both from the same one, and install again |
| The notices were refused, or the question was closed without an answer | Turn on the notifications of Zênite in the settings of the phone. Then close the app and open it again |
| No notice, and nothing in the log | `SELECT registered_at FROM push_devices`, [run like this one](../api/notices.md#see-what-went-out), must have a line for the phone. Without it, open the app with network, and check the permission |
| The notice came late | It [waits for Solarman](../api/notices.md): the one of the day until 21:30, the one of the month until 12:00. The phone may also hold it to save battery |
| Two notices each time | "Zênite" and "Zênite Dev" are both on the phone, each one with its API |

The names of the menus are from the documentation of Expo and Firebase on 2026-12-30. It does not describe the items 3
and 4 of section 4: they are what the page showed on that day.
