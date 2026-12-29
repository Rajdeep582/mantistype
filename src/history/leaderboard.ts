import type { Mode } from "../settings.ts";
import type { Result } from "./analyze.ts";

export const periods = ["All time", "This season", "Last 7 days", "Today"] as const;
export const pageSize = 25;
export type Best = Pick<
  Result,
  "mode" | "detail" | "wpm" | "accuracy" | "raw" | "consistency" | "date" | "elapsed"
>;
export type Player = { id: string; displayName: string; verified?: boolean };
export type Standing = Player & { rank: number | null; best: Best | null; tests: number };
export type Board = {
  players: Standing[];
  me: Standing | null;
  total: number;
  ranked: number;
  matches: number;
  formats: string[];
};
export type FormatRecord = {
  mode: Mode;
  detail: string;
  tests: number;
  best: Best;
  avg: number;
  low: number;
  time: number;
  accuracy: number;
  consistency: number;
  raw: number;
  errors: number;
  backspaces: number;
};
export type PublicProfile = Player & {
  records: FormatRecord[];
  bio?: string;
  country?: string;
  handle?: string;
  avatar?: string;
  createdAt?: string;
};
