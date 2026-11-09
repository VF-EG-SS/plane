/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import type React from "react";
import { useEffect } from "react";

export const useOutsideClickDetector = (
  ref: React.RefObject<HTMLElement | null>,
  callback: () => void,
  useCapture = true,
  owner?: string
) => {
  useEffect(() => {
    const handleClick = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Node) || !ref.current || ref.current.contains(target)) return;
      const element = target instanceof Element ? target : target.parentElement;
      const portal = element?.closest("[data-outside-click-owner]");
      if (portal) {
        const visited = new Set<Element>();
        let currentPortal: Element | null = portal;
        while (currentPortal && !visited.has(currentPortal)) {
          visited.add(currentPortal);
          const portalOwner = currentPortal.getAttribute("data-outside-click-owner");
          if (portalOwner === owner) return;
          const trigger = portalOwner ? document.getElementById(portalOwner) : null;
          if (!trigger) break;
          if (ref.current.contains(trigger)) return;
          currentPortal = trigger.closest("[data-outside-click-owner]");
        }
      } else {
        const protectedElement = element?.closest("[data-prevent-outside-click]");
        if (protectedElement && protectedElement.getAttribute("data-prevent-outside-click") !== "false") return;
      }
      callback();
    };
    document.addEventListener("mousedown", handleClick, useCapture);
    document.addEventListener("touchstart", handleClick, useCapture);
    return () => {
      document.removeEventListener("mousedown", handleClick, useCapture);
      document.removeEventListener("touchstart", handleClick, useCapture);
    };
  }, [ref, callback, useCapture, owner]);
};
