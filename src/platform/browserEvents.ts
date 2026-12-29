/**
 * Tiny event bridge used by browser preview mode. It behaves like the Tauri
 * event bus for the events listed in `AppEventMap`: listeners in the current
 * page are called immediately and other windows/popups receive the event over
 * a BroadcastChannel.
 */
type BrowserListener = (payload: unknown) => void;

const CHANNEL_NAME = "quick-note";
const listeners = new Map<string, Set<BrowserListener>>();
let channel: BroadcastChannel | null = null;

function ensureChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") {
    return null;
  }

  if (!channel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener("message", (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; name?: string; payload?: unknown }
        | null;

      if (data?.type === "app-event" && typeof data.name === "string") {
        dispatchLocal(data.name, data.payload);
      }
    });
  }

  return channel;
}

export function dispatchLocal(name: string, payload: unknown): void {
  const handlers = listeners.get(name);

  if (!handlers) {
    return;
  }

  for (const handler of [...handlers]) {
    try {
      handler(payload);
    } catch (error) {
      console.error(`Browser event handler failed for "${name}"`, error);
    }
  }
}

export function subscribeBrowserEvent(
  name: string,
  handler: BrowserListener,
): () => void {
  ensureChannel();

  let handlers = listeners.get(name);

  if (!handlers) {
    handlers = new Set();
    listeners.set(name, handlers);
  }

  handlers.add(handler);

  return () => {
    handlers?.delete(handler);

    if (handlers?.size === 0) {
      listeners.delete(name);
    }
  };
}

export function broadcastBrowserEvent(name: string, payload: unknown): void {
  const activeChannel = ensureChannel();

  dispatchLocal(name, payload);
  activeChannel?.postMessage({ type: "app-event", name, payload });
}
