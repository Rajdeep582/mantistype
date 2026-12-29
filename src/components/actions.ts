import type { Account } from "../account";
import type { Settings } from "../settings";
import type { Result } from "../history/analyze";
export type Panel =
  | "About"
  | "Settings"
  | "Commands"
  | "Save result"
  | "History"
  | "Leaderboard"
  | "Public profile"
  | "Profile"
  | "Theme"
  | "More modes"
  | "Custom text"
  | "Word list"
  | "Reset history";
export type Actions = {
  s: Settings;
  user: Account | null | undefined;
  current: Result | null; running?:boolean;
  custom: string;
  panel: Panel;
  open: (panel: Panel | null, section?: string) => void;
  change: (patch: Partial<Settings>, close?: boolean, text?: string) => void;
  restart: () => void;
  retry?: () => void;
  mistakes?: () => void;
  weak?: () => void;
  shortcut: (key: import("../shortcuts").Shortcut) => void;
  result: (r: Result) => void;
  full: () => void;
  notice: (message: string) => void;
};
