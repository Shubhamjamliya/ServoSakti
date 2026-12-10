import * as Updates from 'expo-updates';

// OTA updates (EAS Update). By default a downloaded update only runs on the launch after the download;
// checking during the splash screen and reloading makes a published update show up on the first launch.

const CHECK_TIMEOUT_MS = 5000;

/** Downloads and starts a newer OTA update if one is published. Resolves when the app should carry on. */
export async function applyPendingUpdate(): Promise<void> {
  if (__DEV__ || !Updates.isEnabled) return;
  const check = (async () => {
    const { isAvailable } = await Updates.checkForUpdateAsync();
    if (!isAvailable) return;
    const { isNew } = await Updates.fetchUpdateAsync();
    if (isNew) await Updates.reloadAsync();
  })().catch(() => {});
  // slow or no network: open the app anyway; expo-updates still applies a finished download next launch
  await Promise.race([check, new Promise((r) => setTimeout(r, CHECK_TIMEOUT_MS))]);
}

/** "Update 10 Dec, 11:42" for the running OTA update, or "" for the code built into the APK. */
export function updateLabel(): string {
  if (!Updates.isEnabled || Updates.isEmbeddedLaunch || !Updates.createdAt) return '';
  return `Update ${Updates.createdAt.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
}
