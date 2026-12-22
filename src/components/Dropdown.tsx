"use client";

import { useEffect, useId, useRef, useState } from "react";

// The open list of a native <select>/<datalist> is drawn by the browser or OS, so CSS
// cannot size or position it. These lists are part of the page and always stay inside it.

export type Option = { value: string; label: string };
type Placement = { up: boolean; right: boolean; maxHeight: number };

const LIST_HEIGHT = 320;
const EDGE = 12;

/** Pick the side with room, inside the dialog when there is one, otherwise the screen. */
function placeList(root: HTMLElement): Placement {
  const box = root.getBoundingClientRect();
  const dialog = root.closest(".modal")?.getBoundingClientRect();
  const below = Math.min(window.innerHeight, dialog?.bottom ?? Infinity) - box.bottom - EDGE;
  const above = box.top - Math.max(0, dialog?.top ?? 0) - EDGE;
  const up = below < 200 && above > below;
  return {
    up,
    right: box.left + box.width / 2 > window.innerWidth / 2,
    maxHeight: Math.max(140, Math.min(LIST_HEIGHT, up ? above : below)),
  };
}

function useList(root: React.RefObject<HTMLDivElement | null>, count: number, onPick: (index: number) => void) {
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [active, setActive] = useState(-1);
  const open = placement !== null;
  const show = (index: number) => {
    if (!root.current) return;
    setPlacement(placeList(root.current));
    setActive(index);
  };
  const close = () => setPlacement(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPlacement(null);
    };
    const dismiss = () => setPlacement(null);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", dismiss);
    };
  }, [open, root]);

  useEffect(() => {
    if (open) root.current?.querySelector(".dropdown-option.active")?.scrollIntoView({ block: "nearest" });
  }, [open, active, root]);

  /** Shared keys; returns true when the key was used. */
  const onKey = (event: React.KeyboardEvent, start: number) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) show(start);
      else if (count) setActive((active + (event.key === "ArrowDown" ? 1 : count - 1) + (active < 0 && event.key === "ArrowUp" ? 1 : 0)) % count);
      return true;
    }
    if (!open) return false;
    if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      onPick(active);
      close();
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return true;
    }
    if (event.key === "Tab") close();
    return false;
  };
  return { placement, open, active, setActive, show, close, onKey };
}

function OptionList({ id, label, options, selected, list, onPick }: {
  id: string;
  label: string;
  options: Option[];
  selected: string;
  list: ReturnType<typeof useList>;
  onPick: (index: number) => void;
}) {
  if (!list.placement || !options.length) return null;
  const { up, right, maxHeight } = list.placement;
  return (
    <ul
      id={id}
      role="listbox"
      aria-label={label}
      className={`dropdown-list${up ? " up" : ""}${right ? " right" : ""}`}
      style={{ maxHeight }}
      // Keep focus on the control, so blur does not close or save early.
      onMouseDown={(event) => event.preventDefault()}
    >
      {options.map((option, index) => (
        <li
          key={option.value}
          id={`${id}-${index}`}
          role="option"
          aria-selected={option.value === selected}
          className={`dropdown-option${index === list.active ? " active" : ""}`}
          onMouseEnter={() => list.setActive(index)}
          onClick={() => {
            onPick(index);
            list.close();
          }}
        >
          {option.label}
        </li>
      ))}
    </ul>
  );
}

/** Replacement for <select>. */
export function Dropdown({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  const pick = (index: number) => onChange(options[index].value);
  const root = useRef<HTMLDivElement>(null);
  const list = useList(root, options.length, pick);
  const current = options.findIndex((option) => option.value === value);
  return (
    <div className="dropdown" ref={root}>
      <button
        type="button"
        role="combobox"
        className="dropdown-button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={list.open}
        aria-controls={id}
        aria-activedescendant={list.open && list.active >= 0 ? `${id}-${list.active}` : undefined}
        onClick={() => (list.open ? list.close() : list.show(Math.max(0, current)))}
        onKeyDown={(event) => list.onKey(event, Math.max(0, current))}
        onBlur={list.close}
      >
        <span>{options[current]?.label ?? value}</span>
        <i aria-hidden="true" />
      </button>
      <OptionList id={id} label={label} options={options} selected={value} list={list} onPick={pick} />
    </div>
  );
}

/** Replacement for <input list>: free text with suggestions. */
export function SuggestInput({ label, value, options, placeholder, onChange, onCommit }: {
  label: string;
  value: string;
  options: string[];
  placeholder?: string;
  onChange: (value: string) => void;
  onCommit: (value: string) => void;
}) {
  const id = useId();
  const search = value.trim().toLowerCase();
  // A finished choice shows every option again, so it is easy to switch.
  const matches = options.includes(value) ? options : options.filter((option) => option.toLowerCase().includes(search));
  const pick = (index: number) => onChange(matches[index]);
  const root = useRef<HTMLDivElement>(null);
  const list = useList(root, matches.length, pick);
  return (
    <div className="dropdown" ref={root}>
      <input
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={list.open && matches.length > 0}
        aria-controls={id}
        aria-activedescendant={list.open && list.active >= 0 ? `${id}-${list.active}` : undefined}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onClick={() => list.show(-1)}
        onChange={(event) => {
          onChange(event.target.value);
          list.show(-1);
        }}
        onKeyDown={(event) => list.onKey(event, 0)}
        onBlur={(event) => {
          list.close();
          onCommit(event.target.value);
        }}
      />
      <OptionList id={id} label={label} options={matches.map((option) => ({ value: option, label: option }))} selected={value} list={list} onPick={pick} />
    </div>
  );
}
