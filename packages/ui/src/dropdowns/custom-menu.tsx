/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { Menu } from "@headlessui/react";
import { ChevronDownOutline, ChevronRightOutline, MoreHorizontalOutline } from "@makeplane/propel/icons";
import * as React from "react";
import ReactDOM from "react-dom";
import { usePopper } from "react-popper";
import { useOutsideClickDetector } from "@plane/hooks";
// plane helpers
// helpers
import { cn } from "../utils";
// hooks
// types
import type {
  ICustomMenuDropdownProps,
  ICustomMenuItemProps,
  ICustomSubMenuProps,
  ICustomSubMenuTriggerProps,
  ICustomSubMenuContentProps,
} from "./helper";

interface PortalProps {
  children: React.ReactNode;
  container?: Element | null;
  asChild?: boolean;
}

function Portal({ children, container, asChild = false }: PortalProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  if (!mounted) {
    return null;
  }

  const targetContainer = container || document.body;

  if (asChild) {
    return ReactDOM.createPortal(children, targetContainer);
  }

  return ReactDOM.createPortal(<div data-radix-portal="">{children}</div>, targetContainer);
}

// Context for main menu to communicate with submenus
const MenuContext = React.createContext<{
  closeAllSubmenus: () => void;
  registerSubmenu: (closeSubmenu: () => void) => () => void;
  closeDropdown: () => void;
  portalContainer: HTMLElement | null;
  closeOnSelect: boolean;
  cancelHoverClose: () => void;
  scheduleHoverClose: () => void;
} | null>(null);

function MenuStateSync({
  open,
  close,
  closeRef,
  onOpenChange,
}: {
  open: boolean;
  close: () => void;
  closeRef: React.MutableRefObject<(() => void) | null>;
  onOpenChange: (open: boolean) => void;
}) {
  React.useEffect(() => {
    closeRef.current = close;
    return () => {
      closeRef.current = null;
    };
  }, [close, closeRef]);

  React.useEffect(() => onOpenChange(open), [open, onOpenChange]);

  return null;
}

function CustomMenu(props: ICustomMenuDropdownProps) {
  const {
    ariaLabel,
    buttonClassName = "",
    customButtonClassName = "",
    customButtonTabIndex = 0,
    placement,
    children,
    className = "",
    customButton,
    disabled = false,
    ellipsis = false,
    label,
    maxHeight = "md",
    noBorder = false,
    noChevron = false,
    optionsClassName = "",
    menuItemsClassName = "",
    verticalEllipsis = false,
    portalElement,
    menuButtonOnClick,
    onMenuClose,
    tabIndex,
    closeOnSelect = true,
    openOnHover = false,
    useCaptureForOutsideClick = true,
  } = props;

  const [referenceElement, setReferenceElement] = React.useState<HTMLButtonElement | null>(null);
  const [popperElement, setPopperElement] = React.useState<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = React.useState(false);
  // refs
  const dropdownRef = React.useRef<HTMLDivElement | null>(null);
  const headlessCloseRef = React.useRef<(() => void) | null>(null);
  const isOpenRef = React.useRef(false);
  const openBeforePointerDown = React.useRef<boolean | null>(null);
  const hoverTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelHoverClose = React.useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);
  React.useEffect(() => cancelHoverClose, [cancelHoverClose]);
  const submenuClosersRef = React.useRef<Set<() => void>>(new Set());

  const {
    styles,
    attributes,
    state: popperState,
  } = usePopper(referenceElement, popperElement, {
    placement: placement ?? "auto",
    strategy: "fixed",
  });

  React.useEffect(() => {
    if (isOpen) popperElement?.focus();
  }, [isOpen, popperElement]);

  const closeAllSubmenus = React.useCallback(() => {
    submenuClosersRef.current.forEach((closeSubmenu) => closeSubmenu());
  }, []);

  const registerSubmenu = React.useCallback((closeSubmenu: () => void) => {
    submenuClosersRef.current.add(closeSubmenu);
    return () => {
      submenuClosersRef.current.delete(closeSubmenu);
    };
  }, []);

  const handleOpenChange = React.useCallback((open: boolean) => {
    // A nested combobox can take over Headless UI's menu stack.
    // Explicit dismissal handlers close the visible menu and its nested pickers.
    if (!open) return;
    if (isOpenRef.current === open) return;
    isOpenRef.current = open;
    setIsOpen(open);
  }, []);

  const openDropdown = () => {
    if (!disabled && !isOpen) {
      referenceElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })
      );
    }
  };

  const closeDropdown = React.useCallback(() => {
    headlessCloseRef.current?.();
    if (isOpenRef.current) {
      isOpenRef.current = false;
      setIsOpen(false);
      closeAllSubmenus();
      onMenuClose?.();
    }
  }, [closeAllSubmenus, onMenuClose]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeDropdown();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, closeDropdown]);

  const handleMenuButtonClick = () => {
    // Headless UI toggles on pointerdown for a mouse. Use the state from before
    // that press, otherwise the opening click immediately closes the menu again.
    if (openBeforePointerDown.current ?? isOpenRef.current) closeDropdown();
    openBeforePointerDown.current = null;
    menuButtonOnClick?.();
  };

  const handleMouseEnter = () => {
    cancelHoverClose();
    if (openOnHover) openDropdown();
  };

  const handleMouseLeave = React.useCallback(() => {
    cancelHoverClose();
    if (openOnHover && isOpenRef.current) {
      hoverTimer.current = setTimeout(closeDropdown, 150);
    }
  }, [cancelHoverClose, openOnHover, closeDropdown]);

  useOutsideClickDetector(dropdownRef, closeDropdown, useCaptureForOutsideClick);

  const menuContextValue = React.useMemo(
    () => ({
      closeAllSubmenus,
      registerSubmenu,
      closeDropdown,
      portalContainer: popperElement,
      closeOnSelect,
      cancelHoverClose,
      scheduleHoverClose: handleMouseLeave,
    }),
    [closeAllSubmenus, registerSubmenu, closeDropdown, popperElement, closeOnSelect, handleMouseLeave, cancelHoverClose]
  );

  let menuItems = (
    <Menu.Items
      modal={false}
      onKeyDownCapture={(event) => {
        if (event.key === "Escape" || event.key === "Tab") closeDropdown();
      }}
      data-prevent-outside-click={!!portalElement}
      data-outside-click-owner={referenceElement?.id}
      ref={setPopperElement}
      style={{
        ...styles.popper,
        visibility: popperState?.elements.popper === popperElement ? "visible" : "hidden",
      }}
      {...attributes.popper}
      className={cn(
        "fixed z-30 translate-y-0",
        menuItemsClassName
      )} /** translate-y-0 is a hack to create new stacking context. Required for safari  */
      static
    >
      <div
        className={cn(
          "shadow-md my-1 min-w-[12rem] overflow-y-scroll rounded-md border border-strong-1 bg-surface-1 px-2 py-2.5 text-11 whitespace-nowrap ring-1 ring-strong-1/15 outline-none focus:outline-none",
          {
            "max-h-60": maxHeight === "lg",
            "max-h-48": maxHeight === "md",
            "max-h-36": maxHeight === "rg",
            "max-h-28": maxHeight === "sm",
          },
          optionsClassName
        )}
      >
        <MenuContext.Provider value={menuContextValue}>{children}</MenuContext.Provider>
      </div>
    </Menu.Items>
  );

  if (portalElement) {
    menuItems = ReactDOM.createPortal(menuItems, portalElement);
  }

  return (
    <Menu
      as="div"
      ref={dropdownRef}
      tabIndex={tabIndex}
      className={cn("relative w-min text-left", className)}
      onKeyDownCapture={(event) => {
        if (event.key === "Escape" || event.key === "Tab") closeDropdown();
      }}
      onPointerDownCapture={(event) => {
        if (referenceElement?.contains(event.target as Node)) {
          openBeforePointerDown.current = isOpenRef.current;
        }
      }}
      role="presentation"
      onClick={(e) => {
        e.stopPropagation();
        // Headless UI handles the menu click before this cancels the parent link.
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      data-main-menu="true"
    >
      {({ open, close }) => (
        <>
          <MenuStateSync open={open} close={close} closeRef={headlessCloseRef} onOpenChange={handleOpenChange} />
          {customButton ? (
            <Menu.Button as={React.Fragment}>
              <button
                ref={setReferenceElement}
                type="button"
                onClickCapture={handleMenuButtonClick}
                className={customButtonClassName}
                tabIndex={customButtonTabIndex}
                disabled={disabled}
                aria-label={ariaLabel}
              >
                {customButton}
              </button>
            </Menu.Button>
          ) : (
            <>
              {ellipsis || verticalEllipsis ? (
                <Menu.Button as={React.Fragment}>
                  <button
                    ref={setReferenceElement}
                    type="button"
                    onClickCapture={handleMenuButtonClick}
                    disabled={disabled}
                    className={`relative grid place-items-center rounded-sm p-1 text-secondary outline-none hover:text-primary ${
                      disabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-layer-transparent-hover"
                    } ${buttonClassName}`}
                    tabIndex={customButtonTabIndex}
                    aria-label={ariaLabel}
                  >
                    <MoreHorizontalOutline className={`h-3.5 w-3.5 ${verticalEllipsis ? "rotate-90" : ""}`} />
                  </button>
                </Menu.Button>
              ) : (
                <Menu.Button as={React.Fragment}>
                  <button
                    ref={setReferenceElement}
                    type="button"
                    className={`flex items-center justify-between gap-1 rounded-md px-2.5 py-1 text-11 whitespace-nowrap duration-300 ${
                      open ? "text-primary" : "text-secondary"
                    } ${noBorder ? "" : "shadow-sm border border-strong focus:outline-none"} ${
                      disabled ? "cursor-not-allowed text-secondary" : "cursor-pointer hover:bg-layer-transparent-hover"
                    } ${buttonClassName}`}
                    onClickCapture={handleMenuButtonClick}
                    tabIndex={customButtonTabIndex}
                    disabled={disabled}
                    aria-label={ariaLabel}
                  >
                    {label}
                    {!noChevron && <ChevronDownOutline className="h-3.5 w-3.5" />}
                  </button>
                </Menu.Button>
              )}
            </>
          )}
          {isOpen && menuItems}
        </>
      )}
    </Menu>
  );
}

// SubMenu context for closing submenu from nested items
const SubMenuContext = React.createContext<{ closeSubmenu: () => void } | null>(null);

// Hook to use submenu context
const useSubMenu = () => React.useContext(SubMenuContext);

// SubMenu implementation
function SubMenu(props: ICustomSubMenuProps) {
  const {
    children,
    trigger,
    disabled = false,
    className = "",
    contentClassName = "",
    placement = "right-start",
  } = props;

  const [isOpen, setIsOpen] = React.useState(false);
  const [referenceElement, setReferenceElement] = React.useState<HTMLSpanElement | null>(null);
  const [popperElement, setPopperElement] = React.useState<HTMLDivElement | null>(null);
  const submenuRef = React.useRef<HTMLDivElement | null>(null);

  const menuContext = React.useContext(MenuContext);

  const { styles, attributes } = usePopper(referenceElement, popperElement, {
    placement,
    strategy: "absolute",
    modifiers: [
      {
        name: "offset",
        options: {
          offset: [0, 4],
        },
      },
      {
        name: "flip",
        options: {
          fallbackPlacements: ["left-start", "right-end", "left-end", "top-start", "bottom-start"],
        },
      },
      {
        name: "preventOverflow",
        options: {
          padding: 8,
        },
      },
    ],
  });

  const closeSubmenu = React.useCallback(() => {
    setIsOpen(false);
  }, []);

  // Register this submenu with the main menu context
  React.useEffect(() => {
    if (menuContext) {
      return menuContext.registerSubmenu(closeSubmenu);
    }
  }, [menuContext, closeSubmenu]);

  const toggleSubmenu = () => {
    if (!disabled) {
      // Close other submenus when opening this one
      if (!isOpen && menuContext) {
        menuContext.closeAllSubmenus();
      }
      setIsOpen(!isOpen);
    }
  };

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleSubmenu();
  };

  const subMenuContextValue = React.useMemo(() => ({ closeSubmenu }), [closeSubmenu]);

  // Close submenu when clicking on other menu items
  React.useEffect(() => {
    const handleMenuItemClick = (e: Event) => {
      const target = e.target as HTMLElement;
      // Check if the click is on a menu item that's not part of this submenu
      if (target.closest('[role="menuitem"]') && !submenuRef.current?.contains(target)) {
        closeSubmenu();
      }
    };

    document.addEventListener("click", handleMenuItemClick);
    return () => {
      document.removeEventListener("click", handleMenuItemClick);
    };
  }, [closeSubmenu]);

  return (
    <div ref={submenuRef} className={cn("relative", className)}>
      <span ref={setReferenceElement} className="w-full">
        <Menu.Item as={React.Fragment} disabled={disabled}>
          {({ active }) => (
            <button
              type="button"
              className={cn(
                "font-inherit flex w-full cursor-pointer items-center justify-between rounded-sm border-0 bg-transparent px-1 py-1.5 text-left text-secondary outline-none select-none",
                {
                  "bg-layer-transparent-hover": active && !disabled,
                  "text-placeholder": disabled,
                  "cursor-not-allowed": disabled,
                }
              )}
              onClick={handleClick}
              disabled={disabled}
            >
              <span className="flex-1">{trigger}</span>
              <ChevronRightOutline className="h-3.5 w-3.5 flex-shrink-0" />
            </button>
          )}
        </Menu.Item>
      </span>

      {isOpen && (
        <Portal container={menuContext?.portalContainer}>
          <div
            ref={setPopperElement}
            style={styles.popper}
            {...attributes.popper}
            className={cn(
              "shadow-md absolute z-30 min-w-[12rem] overflow-hidden rounded-md border border-strong-1 bg-surface-1 p-1 text-11 ring-1 ring-strong-1/15",
              contentClassName
            )}
            data-prevent-outside-click="true"
            data-outside-click-owner={
              menuContext?.portalContainer?.getAttribute("data-outside-click-owner") ?? undefined
            }
            onMouseEnter={menuContext?.cancelHoverClose}
            onMouseLeave={menuContext?.scheduleHoverClose}
          >
            <SubMenuContext.Provider value={subMenuContextValue}>{children}</SubMenuContext.Provider>
          </div>
        </Portal>
      )}
    </div>
  );
}

function MenuItem(props: ICustomMenuItemProps) {
  const { children, disabled = false, onClick, className } = props;
  const submenuContext = useSubMenu();
  const menuContext = React.useContext(MenuContext);

  return (
    <Menu.Item
      as="button"
      type="button"
      disabled={disabled}
      className={({ active }) =>
        cn(
          "w-full truncate rounded-sm px-1 py-1.5 text-left text-secondary select-none",
          { "bg-layer-transparent-hover": active && !disabled, "text-placeholder": disabled },
          className
        )
      }
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        event.stopPropagation();
        onClick?.(event);
        if (menuContext?.closeOnSelect !== false) {
          menuContext?.closeDropdown();
          submenuContext?.closeSubmenu();
        } else {
          event.preventDefault();
        }
      }}
    >
      {children}
    </Menu.Item>
  );
}

function SubMenuTrigger(props: ICustomSubMenuTriggerProps) {
  const { children, disabled = false, className } = props;

  return (
    <Menu.Item as="div" disabled={disabled}>
      {({ active }) => (
        <div
          className={cn(
            "flex w-full items-center justify-between rounded-sm px-1 py-1.5 text-left text-secondary select-none",
            {
              "bg-layer-transparent-hover": active && !disabled,
              "text-placeholder": disabled,
              "cursor-pointer": !disabled,
              "cursor-not-allowed": disabled,
            },
            className
          )}
        >
          <span className="flex-1">{children}</span>
          <ChevronRightOutline className="h-3.5 w-3.5 flex-shrink-0" />
        </div>
      )}
    </Menu.Item>
  );
}

function SubMenuContent(props: ICustomSubMenuContentProps) {
  const { children, className } = props;

  return (
    <div
      className={cn(
        "shadow-md z-[15] min-w-[12rem] overflow-hidden rounded-md border border-strong-1 bg-surface-1 p-1 text-11 ring-1 ring-strong-1/15",
        className
      )}
    >
      {children}
    </div>
  );
}

// Add all components as static properties for external use
CustomMenu.Portal = Portal;
CustomMenu.MenuItem = MenuItem;
CustomMenu.SubMenu = SubMenu;
CustomMenu.SubMenuTrigger = SubMenuTrigger;
CustomMenu.SubMenuContent = SubMenuContent;

export { CustomMenu };
