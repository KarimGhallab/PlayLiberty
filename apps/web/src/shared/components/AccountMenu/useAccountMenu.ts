import type { RefObject } from 'react';
import { useRef, useState } from 'react';

import { useDismissibleMenu } from '../useDismissibleMenu/useDismissibleMenu';

export interface AccountMenuControls {
  readonly open: boolean;
  readonly toggle: () => void;
  /* A chosen menu action closes the panel and returns focus to the trigger. */
  readonly select: (action: () => void) => void;
  readonly rootRef: RefObject<HTMLDivElement | null>;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
}

export function useAccountMenu(): AccountMenuControls {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useDismissibleMenu({
    open,
    containerRef: rootRef,
    triggerRef,
    onOpen: () => setOpen(true),
    onClose: () => setOpen(false)
  });

  const select = (action: () => void): void => {
    setOpen(false);
    triggerRef.current?.focus();
    action();
  };

  return {
    open,
    toggle: () => setOpen(value => !value),
    select,
    rootRef,
    triggerRef,
    panelRef
  };
}
