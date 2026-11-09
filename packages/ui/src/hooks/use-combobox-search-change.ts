/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useRef } from "react";
import type { FormEvent } from "react";

/** These pickers use their input to filter options, not to clear the selection. */
export function useComboboxSearchChange<T>(onChange: ((value: T) => void) | undefined) {
  const clearingSearchEvent = useRef<Event | null>(null);

  const onInputCapture = (event: FormEvent<HTMLElement>) => {
    clearingSearchEvent.current =
      event.target instanceof HTMLInputElement && event.target.value === "" ? event.nativeEvent : null;
  };

  const handleChange = (value: T) => {
    // Headless UI emits null synchronously while handling the empty input event.
    // A later explicit null-option selection happens after that event finishes.
    const inputEvent = clearingSearchEvent.current;
    if (value === null && inputEvent && inputEvent.eventPhase !== Event.NONE) return;
    onChange?.(value);
  };

  return { onChange: handleChange, onInputCapture };
}
