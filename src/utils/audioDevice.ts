export async function acquireMicrophoneWithFallback(
  preferredDeviceId?: string
): Promise<{ stream: MediaStream | null; notice: string | null }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    return {
      stream: null,
      notice: 'Microphone capture is unavailable in this browser. Type your message instead.',
    };
  }

  let primaryErr: any = null;
  if (preferredDeviceId && preferredDeviceId !== 'default') {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: preferredDeviceId } },
      });
      return { stream, notice: null };
    } catch (err: any) {
      primaryErr = err;
    }
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return { stream, notice: null };
  } catch (err: any) {
    primaryErr = err;
  }

  const primaryName = primaryErr?.name || '';
  if (
    (primaryName === 'NotFoundError' ||
      primaryName === 'DevicesNotFoundError' ||
      primaryName === 'OverconstrainedError') &&
    typeof navigator.mediaDevices.enumerateDevices === 'function'
  ) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(d => d.kind === 'audioinput' && d.deviceId);
      for (const dev of audioInputs) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: { deviceId: { exact: dev.deviceId } },
          });
          return { stream, notice: null };
        } catch {
          // Try next audio input device
        }
      }
    } catch {
      // Ignore enumerate failure
    }
  }

  const errMsg = String(primaryErr?.message || '');
  if (primaryName === 'NotAllowedError' || primaryName === 'PermissionDeniedError') {
    return {
      stream: null,
      notice: 'Microphone permission is blocked here. Allow microphone access in browser settings or type instead.',
    };
  }
  if (primaryName === 'NotFoundError' || primaryName === 'DevicesNotFoundError' || /not found/i.test(errMsg)) {
    return {
      stream: null,
      notice: 'No active microphone was found on this device. Connect a mic or type directly in the box.',
    };
  }

  return {
    stream: null,
    notice: 'Microphone is unavailable right now. Connect a mic or type directly in the box.',
  };
}
