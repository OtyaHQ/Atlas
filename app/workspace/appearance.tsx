"use client";

import { useSyncExternalStore } from "react";
import "./workspace-appearance.css";

type Appearance = "light" | "dark" | "system";
const KEY = "opoint_web_appearance";
const EVENT = "opoint-appearance-change";
let remembered: Appearance = "light";

function normalize(value: unknown): Appearance {
  return value === "dark" || value === "system" || value === "light" ? value : "light";
}
function getAppearance(): Appearance {
  try { return normalize(window.localStorage.getItem(KEY) ?? remembered); }
  catch { return remembered; }
}
function serverAppearance(): Appearance { return "light"; }
function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => { window.removeEventListener(EVENT, notify); window.removeEventListener("storage", notify); };
}
export function useWorkspaceAppearance() {
  return useSyncExternalStore(subscribe, getAppearance, serverAppearance);
}
export function WorkspaceAppearanceControl() {
  const mode = useWorkspaceAppearance();
  return <label className="opoint-appearance-control">
    <span>Appearance</span>
    <select aria-label="Appearance" value={mode} onChange={event => {
      remembered = normalize(event.target.value);
      try { window.localStorage.setItem(KEY, remembered); } catch {}
      window.dispatchEvent(new Event(EVENT));
    }}><option value="light">Light</option><option value="dark">Dark</option><option value="system">Device</option></select>
  </label>;
}
