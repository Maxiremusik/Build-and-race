import { tr } from './i18n.js';
// Keep feature detection in the hub independent from the Three.js race bundle.
function allowsXR() {
  const policy = globalThis.document?.permissionsPolicy ?? globalThis.document?.featurePolicy;
  return !policy?.allowsFeature || policy.allowsFeature('xr-spatial-tracking');
}

export async function supportsRaceXR() {
  if (!globalThis.isSecureContext || !navigator.xr?.isSessionSupported) return false;
  try {
    if (!allowsXR() || !navigator.xr.requestSession) return false;
    return await navigator.xr.isSessionSupported('immersive-vr');
  } catch {
    return false;
  }
}

// Call synchronously from the activating click, before loading a course or renderer.
export function requestRaceXR() {
  if (!globalThis.isSecureContext || !navigator.xr)
    return Promise.reject(new Error(tr('VR benötigt HTTPS und einen WebXR-fähigen Browser.')));
  if (!allowsXR())
    return Promise.reject(new DOMException('WebXR disabled by the embedding page', 'SecurityError'));
  return navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'hand-tracking'] });
}

export function xrErrorText(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError')
    return tr('Der VR-Start wurde abgelehnt. Prüfe die Berechtigung im Browser und versuche es erneut.');
  if (error?.name === 'NotSupportedError')
    return tr('Das Headset unterstützt diesen VR-Modus nicht.');
  if (error?.name === 'InvalidStateError')
    return tr('Eine VR-Sitzung ist bereits geöffnet. Beende sie und versuche es erneut.');
  return tr('VR konnte nicht starten. Prüfe die Verbindung zum Headset und versuche es erneut.');
}
