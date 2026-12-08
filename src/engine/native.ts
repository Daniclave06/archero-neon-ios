import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function initNativeViewport(): Promise<void> {
  if (!isNative()) return;
  try {
    await StatusBar.hide();
  } catch {
    // Ignore on web/Safari
  }
}

export async function hapticCrash(heavy = false): Promise<void> {
  if (!isNative()) return;
  try {
    await Haptics.impact({ style: heavy ? ImpactStyle.Heavy : ImpactStyle.Medium });
  } catch {
    // Ignore
  }
}

export async function hapticSuccess(): Promise<void> {
  if (!isNative()) return;
  try {
    await Haptics.notification({ type: NotificationType.Success });
  } catch {
    // Ignore
  }
}

export async function hapticTap(): Promise<void> {
  if (!isNative()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Ignore
  }
}
