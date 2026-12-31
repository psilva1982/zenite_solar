/** Only Android gets notices. On the other platforms, these functions do nothing. */

export async function registerPhone(): Promise<void> {}

export async function forgetPhone(): Promise<void> {}

export async function finishForgettingPhone(): Promise<void> {}

export function watchDeviceToken(): () => void {
  return () => {};
}

export function showNoticesWithAppOpen(): void {}
