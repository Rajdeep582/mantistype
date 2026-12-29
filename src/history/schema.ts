import * as z from "zod/mini";
import { schema, modes } from "../settings.ts";

const n = z.number().check(z.nonnegative());
const count = z.int().check(z.nonnegative());
const percent = z.number().check(z.minimum(0), z.maximum(100));
const stat = z
  .object({
    name: z.string().check(z.maxLength(12)),
    hits: count,
    errors: count,
    latency: n,
    dwell: n,
    flight: z.number(),
    intervals: count,
    releases: count,
    flights: count,
  })
  .check(
    z.refine(
      (s) => s.errors <= s.hits && s.intervals <= s.hits && s.releases <= s.hits && s.flights <= s.intervals,
    ),
  );
// Corrections may legitimately subtract credit earned in a previous bucket.
const bucket = z
  .object({ raw: count, errors: count, net: z.optional(z.int()) })
  .check(z.refine((b) => b.errors <= b.raw && (b.net === undefined || b.net <= b.raw - b.errors)));
export const result = z.object({
  id: z.uuid(),
  date: z.int().check(z.minimum(0), z.maximum(8640000000000000)),
  mode: z.enum(modes),
  detail: z.string().check(z.maxLength(120)),
  backspaces: count,
  wpm: n,
  raw: n,
  elapsed: n,
  accuracy: percent,
  consistency: percent,
  errors: count,
  buckets: z.array(bucket).check(z.minLength(1), z.maxLength(86400)),
  stats: z.array(stat).check(z.maxLength(20000)),
  recall: z.optional(
    z
      .array(
        z
          .object({
            text: z.string().check(z.regex(/^[^\s\p{Cc}]{1,24}( [^\s\p{Cc}]{1,24})?$/u)),
            attempts: z.int().check(z.minimum(1), z.maximum(1000000)),
            misses: z.int().check(z.minimum(0), z.maximum(1000000)),
          })
          .check(z.refine((entry) => entry.misses <= entry.attempts)),
      )
      .check(z.maxLength(400)),
  ),
});
export const backup = z.object({ version: z.literal(1), settings: schema, history: z.array(result) });
