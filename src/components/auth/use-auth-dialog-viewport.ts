import { useLayoutEffect, useState } from 'react';

// Safari can scroll the layout viewport while the software keyboard is open,
// even when Radix has disabled ordinary document scrolling.
function lockPageScroll() {
  const x = window.scrollX;
  const y = window.scrollY;
  const root = document.documentElement.style;
  const body = document.body.style;
  const changes = [
    { style: root, property: 'overflow', value: 'hidden' },
    { style: root, property: 'overscroll-behavior', value: 'none' },
    { style: body, property: 'position', value: 'fixed' },
    { style: body, property: 'top', value: `${-y}px` },
    { style: body, property: 'left', value: `${-x}px` },
    { style: body, property: 'width', value: '100%' },
  ];
  const previous = changes.map(({ style, property }) => ({
    style,
    property,
    value: style.getPropertyValue(property),
    priority: style.getPropertyPriority(property),
  }));

  for (const { style, property, value } of changes) {
    // Radix's scroll lock also sets body.position with !important.
    style.setProperty(property, value, 'important');
  }

  return () => {
    for (const { style, property, value, priority } of previous) {
      if (value) style.setProperty(property, value, priority);
      else style.removeProperty(property);
    }
    window.scrollTo(x, y);
  };
}

function keepFocusedInputVisible(dialog: HTMLDivElement) {
  const input = document.activeElement;
  if (!(input instanceof HTMLInputElement) || !dialog.contains(input)) return;

  const field = input.getBoundingClientRect();
  const bounds = dialog.getBoundingClientRect();
  const top = bounds.top + 8;
  const bottom = bounds.bottom - 8;

  // Scroll the sheet itself; scrollIntoView can also move the document on iOS.
  if (field.bottom > bottom) dialog.scrollTop += field.bottom - bottom;
  else if (field.top < top) dialog.scrollTop -= top - field.top;
}

export function useAuthDialogViewport() {
  const [element, setDialog] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!element) return;
    const dialog = element;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const touch = window.matchMedia('(any-pointer: coarse)');
    const viewport = window.visualViewport;
    let unlock: (() => void) | undefined;
    let frame = 0;

    function clearViewport() {
      dialog.style.removeProperty('--auth-dialog-bottom');
      dialog.style.removeProperty('--auth-dialog-max-height');
      dialog.style.removeProperty('--auth-dialog-center');
      unlock?.();
      unlock = undefined;
    }

    function syncViewport() {
      if (!desktop.matches || touch.matches || navigator.maxTouchPoints > 0) {
        unlock ??= lockPageScroll();
      } else {
        unlock?.();
        unlock = undefined;
      }

      const height = viewport?.height ?? window.innerHeight;
      const top = viewport?.offsetTop ?? 0;
      const bottom = Math.max(
        0,
        document.documentElement.clientHeight - top - height,
      );
      dialog.style.setProperty('--auth-dialog-center', `${top + height / 2}px`);
      dialog.style.setProperty('--auth-dialog-bottom', `${bottom}px`);
      dialog.style.setProperty(
        '--auth-dialog-max-height',
        `${Math.max(0, height - 8)}px`,
      );
      keepFocusedInputVisible(dialog);
    }

    function scheduleSync() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(syncViewport);
    }

    syncViewport();
    viewport?.addEventListener('resize', scheduleSync);
    viewport?.addEventListener('scroll', scheduleSync);
    window.addEventListener('resize', scheduleSync);
    desktop.addEventListener('change', scheduleSync);
    touch.addEventListener('change', scheduleSync);
    dialog.addEventListener('focusin', scheduleSync);

    return () => {
      cancelAnimationFrame(frame);
      viewport?.removeEventListener('resize', scheduleSync);
      viewport?.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      desktop.removeEventListener('change', scheduleSync);
      touch.removeEventListener('change', scheduleSync);
      dialog.removeEventListener('focusin', scheduleSync);
      clearViewport();
    };
  }, [element]);

  return setDialog;
}
