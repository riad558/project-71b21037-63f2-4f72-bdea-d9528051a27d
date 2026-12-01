/**
 * Browser-side helpers for the Pi Network SDK.
 *
 * The SDK script is injected only when a payment is actually started, so pages
 * that never touch payments don't load a third-party script. Everything here is
 * safe to import from SSR: no module-level code touches `window`.
 */

export const PI_SDK_URL = "https://sdk.minepi.com/pi-sdk.js";

/**
 * `true` while the app is registered on Pi Testnet / the sandbox environment.
 * Flip to `false` once the app is approved for Pi mainnet.
 */
export const PI_SANDBOX = true;

export type PiPaymentData = {
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
};

export type PiCallbacks = {
  onReadyForServerApproval: (paymentId: string) => void | Promise<void>;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void | Promise<void>;
  onCancel: (paymentId: string) => void | Promise<void>;
  onError: (error: Error, payment?: unknown) => void | Promise<void>;
  onClosed?: () => void;
};

export type PiUser = { uid: string; username?: string | null };

export type PiGlobal = {
  init: (options: { version: string; sandbox?: boolean }) => Promise<void>;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound?: (payment: unknown) => void,
  ) => Promise<{ user: PiUser | null; accessToken: string }>;
  createPayment: (data: PiPaymentData, callbacks: PiCallbacks) => void;
};

declare global {
  interface Window {
    Pi?: PiGlobal;
  }
}

let pending: Promise<PiGlobal | null> | null = null;

/** Load `pi-sdk.js` once and hand back the global `Pi` object, or `null` if unavailable. */
export function loadPiSdk(): Promise<PiGlobal | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.Pi) return Promise.resolve(window.Pi);
  if (pending) return pending;

  pending = new Promise<PiGlobal | null>((resolve) => {
    const script = document.createElement("script");
    script.src = PI_SDK_URL;
    script.async = true;
    script.onload = () => resolve(window.Pi ?? null);
    script.onerror = () => {
      pending = null;
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return pending;
}

/** Cheap hint for copy: the Pi Browser identifies itself in the user agent. */
export function inPiBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /PiBrowser|pi\.browser/i.test(navigator.userAgent);
}

/**
 * Hand back the Pi SDK, or `null` when a payment cannot work here.
 *
 * The Pi Browser injects `pi-sdk.js` into every page it opens, so a `window.Pi`
 * that is already there means the app is running inside the Pi Browser. Outside
 * it, loading the script ourselves is pointless — the payment window would
 * never open — so we only load it as a fallback for older Pi Browser versions
 * that didn't inject it.
 */
export async function getPiSdk(): Promise<PiGlobal | null> {
  if (typeof window === "undefined") return null;
  if (window.Pi) return window.Pi;
  if (!inPiBrowser()) return null;
  return loadPiSdk();
}

export type PiStartError = "not_in_browser" | "init_failed";

/**
 * Start the Pi payment flow. `onReadyForServerApproval` / `onReadyForServerCompletion`
 * must reach the app's own server, which talks to Pi with the secret API key.
 */
export async function startPiPayment(
  data: PiPaymentData,
  callbacks: PiCallbacks,
): Promise<{ ok: true } | { ok: false; error: PiStartError }> {
  const Pi = await getPiSdk();
  if (!Pi) return { ok: false, error: "not_in_browser" };
  try {
    await Pi.init({ version: "2.0", sandbox: PI_SANDBOX });
  } catch {
    return { ok: false, error: "init_failed" };
  }
  Pi.createPayment(data, callbacks);
  return { ok: true };
}
