/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Combobox } from "@headlessui/react";
import type { ElementType, KeyboardEventHandler, MouseEventHandler, ReactNode, Ref } from "react";
import React, { Fragment, forwardRef } from "react";
import { useComboboxSearchChange } from "../hooks/use-combobox-search-change";

type Props = {
  as?: ElementType | undefined;
  ref?: Ref<HTMLElement> | undefined;
  tabIndex?: number | undefined;
  className?: string | undefined;
  value?: string | string[] | null;
  onChange?: (value: any) => void;
  disabled?: boolean | undefined;
  onKeyDown?: KeyboardEventHandler<HTMLDivElement> | undefined;
  onClick?: MouseEventHandler<HTMLDivElement> | undefined;
  multiple?: boolean;
  renderByDefault?: boolean;
  button: ReactNode;
  children: ReactNode;
};

const ComboDropDown = forwardRef(function ComboDropDown(props: Props, ref) {
  const { button, renderByDefault: _renderByDefault, children, onClick, onChange, ...rest } = props;

  const searchChange = useComboboxSearchChange(onChange);

  const preventParentClick: MouseEventHandler<HTMLDivElement> = (event) => {
    onClick?.(event);
    event.preventDefault();
    event.stopPropagation();
  };

  // Keep the real trigger mounted before pointerdown. Swapping a placeholder on
  // pointer entry loses the first click when a user moves and clicks quickly.
  return (
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-expect-error
    <Combobox {...rest} {...searchChange} ref={ref} onClick={preventParentClick}>
      <Combobox.Button as={Fragment}>{button}</Combobox.Button>
      {children}
    </Combobox>
  );
});

ComboDropDown.displayName = "ComboDropDown";

export { ComboDropDown };
