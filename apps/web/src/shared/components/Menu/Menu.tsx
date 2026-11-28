import type { CSSProperties, ReactNode, RefObject } from 'react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { prefersReducedMotion } from '../../useMediaQuery/useMediaQuery';
import styles from './Menu.module.scss';

/*
 * The one renderer every menu uses: the roles, the divider before a destructive
 * item, the close-then-return-focus contract, and the presence that lets an
 * exit finish. The caller owns the trigger, the open state and its styles.
 */

/** `--motion-fast`, 120ms: the one place this component names a time. */
const EXIT_MS = 120;
/** `--space-2`, the panel's gap from its trigger at the default root size. */
const ANCHOR_GAP = 8;

/* A first frame that is fixed and invisible: the panel is measured in a layout
 * effect, and focusing it must not scroll the page before its place is set. */
const UNPLACED_FLOATING_STYLE: CSSProperties = {
  position: 'fixed',
  top: 0,
  right: 0,
  opacity: 0,
  pointerEvents: 'none'
};

export enum MenuVariant {
  Item = 'item',
  Radio = 'radio'
}

export interface MenuItem {
  readonly key: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  readonly checked?: boolean;
  readonly onSelect: () => void;
}

export interface MenuProps {
  readonly items: readonly MenuItem[];
  /* Whether the caller's trigger has the menu open. Closing keeps the node
   * mounted for the exit; it leaves the accessibility tree at once. */
  readonly open: boolean;
  /* The control the menu opened from, where a chosen item returns focus. */
  readonly triggerRef: RefObject<HTMLElement | null>;
  /* Close the menu. Focus moves here, so the caller only clears its state. */
  readonly onClose: () => void;
  readonly className: string;
  readonly itemClassName: string;
  /* Anchor the panel to the viewport rather than the trigger, so a clipping
   * ancestor cannot crop it. */
  readonly floating?: boolean;
  readonly variant?: MenuVariant;
  readonly ariaLabel?: string;
  /* Whether a destructive item is separated from the items above it. */
  readonly divided?: boolean;
  /* The reason the locked items cannot run; drawn under them. */
  readonly note?: string;
}

export default function Menu({
  items,
  open,
  triggerRef,
  onClose,
  className,
  itemClassName,
  floating = false,
  variant = MenuVariant.Item,
  ariaLabel,
  divided = false,
  note
}: MenuProps) {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const [floatingPlacement, setFloatingPlacement] = useState<{
    readonly side: 'above' | 'below';
    readonly style: CSSProperties;
  } | null>(null);

  /* The panel's right edge stays under the trigger, as the anchored styles
   * draw it. A short viewport flips it below rather than running it off the
   * top, and a panel taller than either side scrolls. */
  useLayoutEffect(() => {
    if (!floating || !open) {
      return;
    }

    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (trigger === null || panel === null) {
      return;
    }

    const place = (): void => {
      const rect = trigger.getBoundingClientRect();
      const height = panel.getBoundingClientRect().height;
      const clientWidth = document.documentElement.clientWidth;
      const clientHeight = document.documentElement.clientHeight;
      const spaceAbove = rect.top - ANCHOR_GAP;
      const spaceBelow = clientHeight - rect.bottom - ANCHOR_GAP;
      const side =
        height <= spaceAbove || spaceAbove >= spaceBelow ? 'above' : 'below';
      const room = side === 'above' ? spaceAbove : spaceBelow;
      const capped = height > room;

      setFloatingPlacement({
        side,
        style: {
          position: 'fixed',
          left: 'auto',
          /* The client box, because a fixed right or bottom is measured there
           * and the window may still carry scrollbars. */
          right: `${Math.max(0, clientWidth - rect.right)}px`,
          top: side === 'below' ? `${rect.bottom}px` : 'auto',
          bottom: side === 'above' ? `${clientHeight - rect.top}px` : 'auto',
          maxHeight: capped ? `${Math.max(0, room)}px` : undefined,
          overflowY: capped ? 'auto' : undefined
        }
      });
    };

    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);

    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [floating, open, triggerRef]);

  /* Open mounts at once; close keeps the node through its exit. A reader who
   * asked for no motion gets the unmount at once. */
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }

    if (!mounted) {
      return;
    }

    if (prefersReducedMotion()) {
      setMounted(false);
      setClosing(false);
      return;
    }

    setClosing(true);

    const exit = window.setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, EXIT_MS);

    return () => window.clearTimeout(exit);
  }, [open, mounted]);

  /* A chosen item closes the menu and puts the keyboard back on the control it
   * opened from, then runs its action. */
  const select = (item: MenuItem): void => {
    onClose();
    triggerRef.current?.focus();
    item.onSelect();
  };

  /* A closing node stays for the exit; an opening one is drawn in the same
   * commit, so the caller's focus effect can find its items. */
  if (!open && !mounted) {
    return null;
  }

  const radio = variant === MenuVariant.Radio;

  return (
    <div
      ref={panelRef}
      className={`${styles.menu} ${className}`}
      style={
        floating
          ? (floatingPlacement?.style ?? UNPLACED_FLOATING_STYLE)
          : undefined
      }
      data-side={floating ? floatingPlacement?.side : undefined}
      role="menu"
      aria-label={ariaLabel}
      aria-hidden={closing ? true : undefined}
      data-state={closing ? 'closing' : 'open'}>
      {items.map((item, index) => (
        <Fragment key={item.key}>
          {divided && item.destructive === true && index > 0 ? <hr /> : null}
          <button
            type="button"
            role={radio ? 'menuitemradio' : 'menuitem'}
            tabIndex={-1}
            aria-checked={radio ? item.checked === true : undefined}
            className={itemClassName}
            data-destructive={item.destructive === true ? 'true' : undefined}
            disabled={item.disabled === true}
            onClick={() => select(item)}>
            {item.icon}
            {item.label}
          </button>
        </Fragment>
      ))}
      {note === undefined ? null : <p className={styles.note}>{note}</p>}
    </div>
  );
}
