import type { CSSProperties, RefObject } from 'react';
import { useLayoutEffect, useState } from 'react';

/* The panel sits under the trigger when it fits, above otherwise, and never
 * past a viewport edge. */

/** `--space-2`, the gap between the trigger and the panel. */
const GAP = 8;

const UNPLACED: CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 'auto',
  opacity: 0,
  pointerEvents: 'none'
};

export function useAnchoredPanelStyle(
  open: boolean,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>
): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>(UNPLACED);

  useLayoutEffect(() => {
    if (!open) {
      setStyle(UNPLACED);
      return;
    }

    const trigger = triggerRef.current;
    const panel = panelRef.current;

    if (trigger === null || panel === null) {
      return;
    }

    const place = (): void => {
      const rect = trigger.getBoundingClientRect();
      const clientWidth = document.documentElement.clientWidth;
      const clientHeight = document.documentElement.clientHeight;
      /* Layout size, not the animated box: the entrance scale would otherwise
       * shorten the measured panel and misplace its right edge. */
      const panelWidth = Math.min(panel.offsetWidth, clientWidth - GAP * 2);
      const panelHeight = panel.offsetHeight;
      const spaceAbove = rect.top - GAP;
      const spaceBelow = clientHeight - rect.bottom - GAP;
      const above = panelHeight <= spaceAbove || spaceAbove >= spaceBelow;
      const room = above ? spaceAbove : spaceBelow;

      setStyle({
        position: 'fixed',
        /* Clamped to the viewport: a trigger near the start edge must not push
         * a wide panel off the other side. */
        left: `${Math.max(
          GAP,
          Math.min(rect.right - panelWidth, clientWidth - GAP - panelWidth)
        )}px`,
        right: 'auto',
        maxWidth: `${Math.max(0, clientWidth - GAP * 2)}px`,
        top: above ? 'auto' : `${rect.bottom + GAP}px`,
        bottom: above ? `${clientHeight - rect.top + GAP}px` : 'auto',
        maxHeight: panelHeight > room ? `${Math.max(0, room)}px` : undefined,
        overflowY: panelHeight > room ? 'auto' : undefined
      });
    };

    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);

    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open, panelRef, triggerRef]);

  return style;
}
