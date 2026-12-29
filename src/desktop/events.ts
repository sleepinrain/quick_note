import { useEffect, useRef } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { isTauriRuntime } from "../platform/runtime";
import {
  broadcastBrowserEvent,
  subscribeBrowserEvent,
} from "../platform/browserEvents";
import type { AppEventMap } from "../types/events";

export type AppEventName = keyof AppEventMap;

/**
 * Subscribe to a desktop event in either runtime. Returns an unsubscribe
 * function, which is convenient for React effects and async callers.
 */
export async function listenAppEvent<K extends AppEventName>(
  name: K,
  handler: (payload: AppEventMap[K]) => void,
): Promise<() => void> {
  if (isTauriRuntime()) {
    return listen<AppEventMap[K]>(name, (event) => handler(event.payload));
  }

  return subscribeBrowserEvent(name, (payload) =>
    handler(payload as AppEventMap[K]),
  );
}

export async function emitAppEvent<K extends AppEventName>(
  name: K,
  payload: AppEventMap[K],
): Promise<void> {
  if (isTauriRuntime()) {
    await emit(name, payload);
    return;
  }

  broadcastBrowserEvent(name, payload);
}

export function notifyNotesChanged(
  payload: AppEventMap["notes-changed"],
): Promise<void> {
  return emitAppEvent("notes-changed", payload);
}

/**
 * React hook wrapper around `listenAppEvent` that always calls the latest
 * handler and cleans the listener up on unmount or when the event name changes.
 */
export function useAppEvent<K extends AppEventName>(
  name: K,
  handler: (payload: AppEventMap[K]) => void,
): void {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | null = null;

    listenAppEvent(name, (payload) => handlerRef.current(payload))
      .then((stopListening) => {
        if (cancelled) {
          stopListening();
        } else {
          unlisten = stopListening;
        }
      })
      .catch((error) => {
        console.error(`Failed to listen for "${name}"`, error);
      });

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [name]);
}
