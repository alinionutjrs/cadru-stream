/** Stub minim de DOM pentru testele de stocare (node --test fără browser). */
import { webcrypto } from "node:crypto";

export function setupDomStubs(): void {
  const store = new Map<string, string>();
  const g = globalThis as unknown as {
    localStorage?: Storage;
    window?: unknown;
    crypto?: Crypto;
  };
  if (!g.localStorage) {
    g.localStorage = {
      getItem: (key: string) => (store.has(key) ? (store.get(key) as string) : null),
      setItem: (key: string, value: string) => void store.set(key, String(value)),
      removeItem: (key: string) => void store.delete(key),
      clear: () => store.clear(),
      key: (index: number) => [...store.keys()][index] ?? null,
      get length() {
        return store.size;
      },
    } as Storage;
  }
  if (!g.window) {
    g.window = { dispatchEvent: () => true, addEventListener: () => undefined };
  }
  if (!g.crypto) {
    g.crypto = webcrypto as Crypto;
  }
}
