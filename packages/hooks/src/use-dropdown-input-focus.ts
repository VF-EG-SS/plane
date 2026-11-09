/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useEffect } from "react";
import type { RefObject } from "react";

/** Wait for the positioned panel to become visible before focusing its search. */
export function useDropdownInputFocus(inputRef: RefObject<HTMLInputElement | null> | undefined, enabled: boolean) {
  useEffect(() => {
    if (!enabled || !inputRef) return;
    let frame: number | undefined;
    const focusInput = () => {
      const input = inputRef.current;
      if (!input || input.disabled) return;
      if (getComputedStyle(input).visibility === "hidden") {
        frame = requestAnimationFrame(focusInput);
        return;
      }
      input.focus({ preventScroll: true });
    };
    focusInput();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [inputRef, enabled]);
}
