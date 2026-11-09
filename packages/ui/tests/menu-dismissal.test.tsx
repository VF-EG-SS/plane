import React, { act, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDropdownInputFocus } from "../../hooks/src/use-dropdown-input-focus";
import { useOutsideClickDetector } from "../../hooks/src/use-outside-click-detector";
import { Menu } from "../../propel/src/menu/menu";
import { Combobox as PropelCombobox } from "../../propel/src/combobox/combobox";
import { ContextMenu } from "../src/dropdowns/context-menu/root";
import { CustomSearchSelect } from "../src/dropdowns/custom-search-select";
import { Dropdown } from "../src/dropdown/single-select";
import { Combobox as HeadlessCombobox } from "@headlessui/react";
import { ComboDropDown } from "../src/dropdowns/combo-box";
import { CustomSelect } from "../src/dropdowns/custom-select";
import { CustomMenu } from "../src/dropdowns/custom-menu";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(children: React.ReactNode) {
  await act(async () => root.render(children));
}

async function click(element: EventTarget) {
  await act(async () => {
    element.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    element.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

function button(label: string) {
  const result = [...document.querySelectorAll("button")].find((element) => element.textContent === label);
  if (!result) throw new Error(`Button not found: ${label}`);
  return result;
}

function Detector({ onClose, owner }: { onClose: () => void; owner?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useOutsideClickDetector(ref, onClose, true, owner);
  return <div ref={ref}>Inside</div>;
}

describe("outside interaction detection", () => {
  it("dismisses even when the outside target stops bubbling", async () => {
    const onClose = vi.fn();
    await render(<Detector onClose={onClose} />);
    const outside = document.createElement("button");
    outside.addEventListener("mousedown", (event) => event.stopPropagation());
    document.body.append(outside);
    await click(outside);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores inside interactions, including text node targets", async () => {
    const onClose = vi.fn();
    await render(<Detector onClose={onClose} />);
    await click(container.firstElementChild!);
    await click(container.firstElementChild!.firstChild!);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("dismisses on an outside touch", async () => {
    const onClose = vi.fn();
    await render(<Detector onClose={onClose} />);
    await act(async () => document.body.dispatchEvent(new Event("touchstart", { bubbles: true })));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("honors portal ownership and treats a false prevention marker as outside", async () => {
    const onClose = vi.fn();
    await render(<Detector onClose={onClose} owner="own-menu" />);
    const portal = document.createElement("div");
    portal.setAttribute("data-prevent-outside-click", "true");
    portal.setAttribute("data-outside-click-owner", "own-menu");
    document.body.append(portal);
    await click(portal);
    expect(onClose).not.toHaveBeenCalled();
    portal.setAttribute("data-outside-click-owner", "other-menu");
    await click(portal);
    expect(onClose).toHaveBeenCalledTimes(1);
    portal.setAttribute("data-prevent-outside-click", "false");
    await click(portal);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("preserves unscoped nested picker portals and cleans up on unmount", async () => {
    const onClose = vi.fn();
    await render(<Detector onClose={onClose} />);
    const portal = document.createElement("div");
    portal.setAttribute("data-prevent-outside-click", "");
    document.body.append(portal);
    await click(portal);
    expect(onClose).not.toHaveBeenCalled();
    await render(null);
    await click(document.body);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("custom menus", () => {
  it("closes on selection and calls its close callback once", async () => {
    const onClose = vi.fn();
    const action = vi.fn();
    await render(
      <CustomMenu label="Actions" onMenuClose={onClose} closeOnSelect>
        <CustomMenu.MenuItem onClick={action}>Edit</CustomMenu.MenuItem>
      </CustomMenu>
    );
    await click(button("Actions"));
    await click(button("Edit"));
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps explicit closeOnSelect=false menus open", async () => {
    await render(
      <CustomMenu label="Actions" closeOnSelect={false}>
        <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
      </CustomMenu>
    );
    await click(button("Actions"));
    await click(button("Edit"));
    expect(button("Edit")).toBeTruthy();
  });

  it("keeps portaled submenu actions usable and closes the whole menu on selection", async () => {
    const action = vi.fn();
    await render(
      <CustomMenu label="Actions" portalElement={document.body}>
        <CustomMenu.SubMenu trigger="More">
          <CustomMenu.MenuItem onClick={action}>Archive</CustomMenu.MenuItem>
        </CustomMenu.SubMenu>
      </CustomMenu>
    );
    await click(button("Actions"));
    await click(button("More"));
    await click(button("Archive"));
    expect(action).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.body.textContent).not.toContain("Archive");
  });

  it("closes on outside clicks that stop propagation and can reopen", async () => {
    await render(
      <>
        <CustomMenu label="Actions">
          <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
        </CustomMenu>
        <button onMouseDown={(event) => event.stopPropagation()}>Outside</button>
      </>
    );
    await click(button("Actions"));
    await click(button("Outside"));
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await click(button("Actions"));
    expect(button("Edit")).toBeTruthy();
  });

  it("does not cancel link navigation inside menu items", async () => {
    await render(
      <CustomMenu label="Actions">
        <CustomMenu.MenuItem>
          <a href="#destination">Navigate</a>
        </CustomMenu.MenuItem>
      </CustomMenu>
    );
    await click(button("Actions"));
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    await act(async () => document.querySelector("a")!.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
  });
});

describe("Base UI menus", () => {
  it("opens, selects without calling window.close, and reports dismissal", async () => {
    const closeWindow = vi.spyOn(window, "close");
    const onClose = vi.fn();
    const action = vi.fn();
    await render(
      <Menu label="Actions" onMenuClose={onClose}>
        <Menu.MenuItem onClick={action}>Edit</Menu.MenuItem>
      </Menu>
    );
    await click(button("Actions"));
    await click(document.querySelector('[role="menuitem"]')!);
    expect(action).toHaveBeenCalledTimes(1);
    expect(closeWindow).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("nested portal ownership", () => {
  it("keeps a parent menu open while using its nested select", async () => {
    await render(
      <CustomMenu label="Actions" portalElement={document.body}>
        <CustomSelect label="Choose" value="one" onChange={() => {}}>
          <CustomSelect.Option value="one">One</CustomSelect.Option>
          <CustomSelect.Option value="two">Two</CustomSelect.Option>
        </CustomSelect>
      </CustomMenu>
    );
    await click(button("Actions"));
    await click(button("Choose"));
    await click([...document.querySelectorAll('[role="option"]')].find((element) => element.textContent === "Two")!);
    expect(button("Choose")).toBeTruthy();
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });
});

describe("searchable selects", () => {
  const options = [
    { value: "one", query: "One", content: "One" },
    { value: "two", query: "Two", content: "Two" },
  ];

  it("calls lifecycle callbacks once and ignores outside clicks while closed", async () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onChange = vi.fn();
    await render(
      <CustomSearchSelect
        label="Choose"
        value="one"
        options={options}
        onChange={onChange}
        onOpen={onOpen}
        onClose={onClose}
      />
    );
    await click(document.body);
    expect(onClose).not.toHaveBeenCalled();
    await click(button("Choose"));
    expect(onOpen).toHaveBeenCalledTimes(1);
    await click([...document.querySelectorAll('[role="option"]')].find((element) => element.textContent === "Two")!);
    expect(onChange).toHaveBeenCalledWith("two");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });

  it("keeps multiple selection open until an outside interaction", async () => {
    const onClose = vi.fn();
    await render(
      <CustomSearchSelect label="Choose" multiple value={[]} options={options} onChange={() => {}} onClose={onClose} />
    );
    await click(button("Choose"));
    await click(document.querySelector('[role="option"]')!);
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await click(document.body);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

function ContextMenuFixture({ empty = false }: { empty?: boolean }) {
  const parentRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={parentRef}>Target</div>
      <ContextMenu parentRef={parentRef} items={empty ? [] : [{ key: "edit", title: "Edit", action: () => {} }]} />
    </>
  );
}

describe("context menus", () => {
  it("dismisses on an outside touch", async () => {
    await render(<ContextMenuFixture />);
    await act(async () => container.firstElementChild!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })));
    const overlay = document.querySelector('[data-context-menu="true"]')!.parentElement!;
    expect(overlay.className).toContain("pointer-events-auto");
    await act(async () => document.body.dispatchEvent(new Event("touchstart", { bubbles: true })));
    expect(overlay.className).not.toContain("pointer-events-auto");
  });

  it("handles Enter and arrows safely when all items are hidden", async () => {
    await render(<ContextMenuFixture empty />);
    await act(async () => container.firstElementChild!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })));
    const onError = vi.fn();
    window.addEventListener("error", onError);
    try {
      await act(async () => {
        for (const key of ["ArrowDown", "ArrowUp", "Enter"])
          window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
      expect(onError).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("error", onError);
    }
  });
});

describe("hover and disabled menus", () => {
  it("cancels the close timer when entering its own submenu portal", async () => {
    await render(
      <CustomMenu label="Actions" openOnHover>
        <CustomMenu.SubMenu trigger="More">
          <CustomMenu.MenuItem>Archive</CustomMenu.MenuItem>
        </CustomMenu.SubMenu>
      </CustomMenu>
    );
    await act(async () => button("Actions").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    await click(button("More"));
    await act(async () => {
      button("Actions").dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }));
      button("Archive").dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: document.body }));
    });
    await act(async () => new Promise((resolve) => setTimeout(resolve, 180)));
    expect(button("Archive")).toBeTruthy();
    await act(async () =>
      button("Archive").dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body }))
    );
    await act(async () => new Promise((resolve) => setTimeout(resolve, 180)));
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("does not open disabled menus on hover", async () => {
    await render(
      <CustomMenu label="Actions" disabled openOnHover>
        <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
      </CustomMenu>
    );
    await act(async () => button("Actions").dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });
});

describe("dismissal and keyboard regressions", () => {
  it("closes a custom menu with Escape", async () => {
    const onClose = vi.fn();
    await render(
      <CustomMenu label="Actions" onMenuClose={onClose}>
        <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
      </CustomMenu>
    );
    await click(button("Actions"));
    await act(async () =>
      button("Actions").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))
    );
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("dismisses when interacting with another menu's portal", async () => {
    await render(
      <CustomMenu label="Actions">
        <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
      </CustomMenu>
    );
    await click(button("Actions"));
    const foreignPortal = document.createElement("div");
    foreignPortal.setAttribute("data-prevent-outside-click", "true");
    foreignPortal.setAttribute("data-outside-click-owner", "unrelated-menu");
    document.body.append(foreignPortal);
    await click(foreignPortal);
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("keeps Base UI open state synchronized after an outside dismissal", async () => {
    const onChange = vi.fn();
    const onRowClick = vi.fn();
    const row = document.createElement("div");
    document.body.append(row);
    row.append(container);
    row.addEventListener("click", onRowClick);
    await render(
      <Menu label="Actions" handleOpenChange={onChange}>
        <Menu.MenuItem>Edit</Menu.MenuItem>
      </Menu>
    );
    await click(button("Actions"));
    expect(onChange).toHaveBeenLastCalledWith(true);
    expect(onRowClick).not.toHaveBeenCalled();
    await click(document.body);
    expect(onChange).toHaveBeenLastCalledWith(false);
    await click(button("Actions"));
    expect(onChange).toHaveBeenLastCalledWith(true);
    await click(document.querySelector('[role="menuitem"]')!);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("executes only the nested context action on Enter", async () => {
    const parentAction = vi.fn();
    const childAction = vi.fn();
    function Fixture() {
      const parentRef = useRef<HTMLDivElement>(null);
      return (
        <>
          <div ref={parentRef}>Target</div>
          <ContextMenu
            parentRef={parentRef}
            items={[
              {
                key: "more",
                title: "More",
                action: parentAction,
                nestedMenuItems: [{ key: "archive", title: "Archive", action: childAction }],
              },
            ]}
          />
        </>
      );
    }
    await render(<Fixture />);
    await act(async () => container.firstElementChild!.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true })));
    await click(button("More"));
    await act(async () =>
      button("Archive").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
    );
    expect(childAction).toHaveBeenCalledTimes(1);
    expect(parentAction).not.toHaveBeenCalled();
  });

  it("closes searchable selects after keyboard selection", async () => {
    const onChange = vi.fn();
    await render(
      <CustomSearchSelect
        label="Choose"
        value="one"
        options={[
          { value: "one", query: "One", content: "One" },
          { value: "two", query: "Two", content: "Two" },
        ]}
        onChange={onChange}
      />
    );
    await click(button("Choose"));
    const input = document.querySelector("input")!;
    await act(async () => {
      input.focus();
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }));
    });
    await act(async () =>
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
    );
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });
});

it("opens custom menus with ArrowDown and selects with Enter", async () => {
  const action = vi.fn();
  await render(
    <CustomMenu label="Actions" portalElement={document.body}>
      <CustomMenu.MenuItem onClick={action}>Edit</CustomMenu.MenuItem>
    </CustomMenu>
  );
  await act(async () => {
    button("Actions").focus();
    button("Actions").dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true })
    );
  });
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
  await act(async () =>
    document
      .querySelector('[role="menu"]')!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  );
  expect(action).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

it("toggles custom menus with their trigger and dismisses on Tab", async () => {
  await render(
    <CustomMenu label="Actions">
      <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
    </CustomMenu>
  );
  await click(button("Actions"));
  await click(button("Actions"));
  expect(document.querySelector('[role="menu"]')).toBeNull();
  await click(button("Actions"));
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
  await act(async () =>
    document
      .querySelector('[role="menu"]')!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }))
  );
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

describe("search and scroll regressions", () => {
  const options = [
    { value: "one", query: "One", content: "One" },
    { value: "two", query: "Two", content: "Two" },
  ];

  async function typeQuery(input: HTMLInputElement, value: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  it("focuses search, filters labels, and clears the query after outside dismissal", async () => {
    await render(<CustomSearchSelect label="Choose" value="one" options={options} onChange={() => {}} />);
    await click(button("Choose"));
    const input = document.querySelector("input")!;
    await act(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement).toBe(input);
    await typeQuery(input, "TWO");
    expect([...document.querySelectorAll('[role="option"]')].map((option) => option.textContent)).toEqual(["Two"]);
    await click(document.body);
    await click(button("Choose"));
    expect(document.querySelector("input")!.value).toBe("");
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(2);
  });

  it("keeps the search editable when its portalled panel is clicked", async () => {
    await render(<CustomSearchSelect label="Choose" value="one" options={options} onChange={() => {}} />);
    await click(button("Choose"));
    const input = document.querySelector("input")!;
    await click(input);
    await typeQuery(input, "missing");
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(document.body.textContent).toContain("No matches found");
  });

  it("dismisses the first picker when another picker portal is clicked", async () => {
    await render(<CustomSearchSelect label="Choose" value="one" options={options} onChange={() => {}} />);
    await click(button("Choose"));
    const otherTrigger = document.createElement("button");
    otherTrigger.id = "other-picker";
    const otherPanel = document.createElement("div");
    otherPanel.setAttribute("data-outside-click-owner", otherTrigger.id);
    otherPanel.setAttribute("data-prevent-outside-click", "true");
    document.body.append(otherTrigger, otherPanel);
    await click(otherPanel);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
  });

  it("updates the panel position after its scrolling ancestor moves the trigger", async () => {
    await render(
      <div style={{ overflow: "auto", height: 200 }}>
        <CustomSearchSelect label="Choose" value="one" options={options} onChange={() => {}} />
      </div>
    );
    let triggerTop = 100;
    vi.spyOn(button("Choose"), "getBoundingClientRect").mockImplementation(() => ({
      x: 20,
      y: triggerTop,
      top: triggerTop,
      bottom: triggerTop + 20,
      left: 20,
      right: 120,
      width: 100,
      height: 20,
      toJSON: () => ({}),
    }));
    await click(button("Choose"));
    const panel = document.querySelector<HTMLElement>('[role="listbox"]')!;
    const initialTransform = panel.style.transform;
    triggerTop = 40;
    await act(async () => {
      container.firstElementChild!.dispatchEvent(new Event("scroll"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(panel.style.transform).not.toBe(initialTransform);
    expect(document.querySelector('[role="listbox"]')).toBe(panel);
  });
});

it("filters Base UI combobox search when an uncontrolled query has a change callback", async () => {
  const onSearch = vi.fn();
  const onChange = vi.fn();
  await render(
    <PropelCombobox onValueChange={onChange}>
      <PropelCombobox.Button>Choose framework</PropelCombobox.Button>
      <PropelCombobox.Options showSearch onSearchQueryChange={onSearch}>
        <PropelCombobox.Option value="react">React</PropelCombobox.Option>
        <PropelCombobox.Option value="vue">Vue</PropelCombobox.Option>
      </PropelCombobox.Options>
    </PropelCombobox>
  );
  await click(button("Choose framework"));
  const input = document.querySelector<HTMLInputElement>('input[type="text"]')!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Vue");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(onSearch).toHaveBeenCalledWith("Vue");
  expect([...document.querySelectorAll('[role="option"]')].map((option) => option.textContent)).toEqual(["Vue"]);
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
  );
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  );
  expect(onChange).toHaveBeenCalledWith("vue");
});

it("selects a shared Dropdown option with the keyboard and closes its portalled panel", async () => {
  const onChange = vi.fn();
  await render(
    <Dropdown
      value="one"
      onChange={onChange}
      buttonContent={() => "Choose value"}
      options={[
        { value: "One", data: { id: "one" } },
        { value: "Two", data: { id: "two" } },
      ]}
      keyExtractor={(option) => option.data.id}
      queryArray={["id"]}
    />
  );
  await click(button("Choose value"));
  const input = document.querySelector("input")!;
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
  );
  await act(async () =>
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
  );
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="listbox"]')).toBeNull();
});

it("opens searchable selects with ArrowDown and dismisses from their input with Escape", async () => {
  const onClose = vi.fn();
  await render(
    <CustomSearchSelect
      label="Choose"
      value="one"
      onChange={() => {}}
      onClose={onClose}
      options={[{ value: "one", query: "One", content: "One" }]}
    />
  );
  await act(async () =>
    button("Choose").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, cancelable: true }))
  );
  expect(document.querySelector('[role="listbox"]')).not.toBeNull();
  await act(async () =>
    document
      .querySelector("input")!
      .dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }))
  );
  expect(document.querySelector('[role="listbox"]')).toBeNull();
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("mounts a lazy-requested combobox before the first physical pointer click", async () => {
  function Fixture() {
    const [open, setOpen] = useState(false);
    return (
      <ComboDropDown
        as="div"
        renderByDefault={false}
        value="one"
        onChange={() => {}}
        button={
          <button type="button" onClick={() => setOpen((value) => !value)}>
            Choose status
          </button>
        }
      >
        {open && (
          <HeadlessCombobox.Options as="ul" modal={false} static>
            <HeadlessCombobox.Input />
            <HeadlessCombobox.Option value="one">One</HeadlessCombobox.Option>
          </HeadlessCombobox.Options>
        )}
      </ComboDropDown>
    );
  }
  await render(<Fixture />);
  const trigger = button("Choose status");
  expect(trigger.getAttribute("aria-haspopup")).toBe("listbox");
  await act(async () => {
    const pointerDown = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(pointerDown, "pointerType", { value: "mouse" });
    trigger.dispatchEvent(pointerDown);
  });
  await click(trigger);
  expect(document.querySelector('[role="listbox"]')).not.toBeNull();
});

it("keeps a menu open after Headless UI toggles on mouse pointerdown", async () => {
  await render(
    <CustomMenu label="Actions">
      <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
    </CustomMenu>
  );
  async function physicalClick() {
    const trigger = button("Actions");
    await act(async () => {
      const event = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 });
      Object.defineProperty(event, "pointerType", { value: "mouse" });
      trigger.dispatchEvent(event);
    });
    await click(trigger);
  }
  await physicalClick();
  expect(document.querySelector('[role="menu"]')).not.toBeNull();
  await physicalClick();
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

it("focuses the visible actions panel after physical activation", async () => {
  await render(
    <CustomMenu label="Actions">
      <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
    </CustomMenu>
  );
  const trigger = button("Actions");
  await act(async () => {
    const event = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    trigger.dispatchEvent(event);
  });
  await click(trigger);
  expect(document.activeElement).toBe(document.querySelector('[role="menu"]'));
});

it("dismisses an open menu with Escape when focus remains outside its trigger", async () => {
  await render(
    <>
      <CustomMenu label="Actions">
        <CustomMenu.MenuItem>Edit</CustomMenu.MenuItem>
      </CustomMenu>
      <a href="#work-items">Work items</a>
    </>
  );
  await click(button("Actions"));
  const outside = document.querySelector("a")!;
  await act(async () => {
    outside.focus();
    outside.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  });
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

describe("search pointer focus", () => {
  it.each(["search-select", "dropdown"])("allows the browser to focus a %s input on mouse-down", async (kind) => {
    await render(
      kind === "search-select" ? (
        <CustomSearchSelect
          label="Choose"
          value="one"
          onChange={() => {}}
          options={[{ value: "one", query: "One", content: "One" }]}
        />
      ) : (
        <Dropdown
          value="one"
          onChange={() => {}}
          buttonContent={() => "Choose"}
          keyExtractor={(option) => option.data.id}
          options={[{ value: "One", data: { id: "one" } }]}
        />
      )
    );
    await click(button("Choose"));
    const input = document.querySelector("input")!;
    const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    await act(async () => input.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(false);
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it("waits until a positioned search input is visible before focusing it", async () => {
    let nextFrame: FrameRequestCallback | undefined;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((callback: FrameRequestCallback) => {
        nextFrame = callback;
        return 7;
      })
    );
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    function Fixture() {
      const ref = useRef<HTMLInputElement>(null);
      useDropdownInputFocus(ref, true);
      return <input ref={ref} style={{ visibility: "hidden" }} />;
    }
    await render(<Fixture />);
    const input = document.querySelector("input")!;
    expect(document.activeElement).not.toBe(input);
    expect(nextFrame).toBeDefined();
    input.style.visibility = "visible";
    await act(async () => nextFrame!(0));
    expect(document.activeElement).toBe(input);
  });

  it("cancels pending focus when the picker closes", async () => {
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn(() => 7)
    );
    const cancel = vi.fn();
    vi.stubGlobal("cancelAnimationFrame", cancel);
    function Fixture({ enabled }: { enabled: boolean }) {
      const ref = useRef<HTMLInputElement>(null);
      useDropdownInputFocus(ref, enabled);
      return <input ref={ref} style={{ visibility: "hidden" }} />;
    }
    await render(<Fixture enabled />);
    await render(<Fixture enabled={false} />);
    expect(cancel).toHaveBeenCalledWith(7);
  });
});

it.each(["search-select", "dropdown", "combo-box"])("clears %s search without changing its selection", async (kind) => {
  const onChange = vi.fn();
  function ComboFixture() {
    const [query, setQuery] = useState("");
    return (
      <ComboDropDown as="div" value="one" onChange={onChange} button={<button>Choose</button>}>
        <HeadlessCombobox.Options as="ul" static modal={false}>
          <HeadlessCombobox.Input value={query} onChange={(event) => setQuery(event.target.value)} />
          <HeadlessCombobox.Option value="one">One</HeadlessCombobox.Option>
          <HeadlessCombobox.Option value={null}>None</HeadlessCombobox.Option>
        </HeadlessCombobox.Options>
      </ComboDropDown>
    );
  }
  await render(
    kind === "search-select" ? (
      <CustomSearchSelect
        label="Choose"
        value="one"
        onChange={onChange}
        options={[
          { value: "one", query: "One", content: "One" },
          { value: "two", query: "Two", content: "Two" },
        ]}
      />
    ) : kind === "dropdown" ? (
      <Dropdown
        value="one"
        onChange={onChange}
        buttonContent={() => "Choose"}
        keyExtractor={(option) => option.data.id}
        queryArray={["id"]}
        options={[
          { value: "One", data: { id: "one" } },
          { value: "Two", data: { id: "two" } },
        ]}
      />
    ) : (
      <ComboFixture />
    )
  );
  await click(button("Choose"));
  const input = document.querySelector("input")!;
  const typeQuery = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  await typeQuery("One");
  await typeQuery("");
  expect(onChange).not.toHaveBeenCalled();
  expect(document.querySelectorAll('[role="option"]')).toHaveLength(2);
  if (kind === "combo-box") {
    await click([...document.querySelectorAll('[role="option"]')].find((option) => option.textContent === "None")!);
    expect(onChange).toHaveBeenCalledWith(null);
  }
});
