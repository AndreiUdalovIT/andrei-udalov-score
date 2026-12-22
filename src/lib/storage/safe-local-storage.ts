import type { StateStorage } from 'zustand/middleware';

// Keep client state usable if private browsing, quotas or browser settings block storage.
export const safeLocalStorage: StateStorage = {
  getItem(name) {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem(name, value) {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      // The in-memory state remains available.
    }
  },
  removeItem(name) {
    try {
      window.localStorage.removeItem(name);
    } catch {
      // The in-memory state can still be cleared.
    }
  },
};
