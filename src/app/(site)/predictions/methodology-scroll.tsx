'use client';

import { useEffect } from 'react';

/** The article may arrive after the router has handled its fragment. */
export function MethodologyScroll() {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const id = window.location.hash.slice(1);
      if (id.startsWith('model-')) {
        document.getElementById(id)?.scrollIntoView({ block: 'start' });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return null;
}
