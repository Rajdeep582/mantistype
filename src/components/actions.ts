import type { Account } from "../account";
import type { Settings } from "../settings";
import type { Result } from "../history/analyze";
export type Panel =
  | "About"
  | "Settings"
  | "Commands"
  | "Save result"
  | "History"
  | "Profile"
  | "Theme"
  | "Keyboard"
  | "More modes"
  | "Custom text"
  | "Word list"
  | "Reset history";
export type Actions = {
  s: Settings;
  user: Account | null | undefined;
  current: Result | null;
  custom: string;
  panel: Panel;
  open: (panel: Panel | null) => void;
  change: (patch: Partial<Settings>, close?: boolean, text?: string) => void;
  restart: () => void;
  result: (r: Result) => void;
  full: () => void;
  notice: (message: string) => void;
};
