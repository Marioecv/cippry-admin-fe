"use client";

import { useEffect, useState } from "react";

/** Debounce any fast-changing value (e.g. a search box). */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Parse a coordinate text input into a number | null (empty -> null). */
export function parseCoord(input: string): number | null | undefined {
  const trimmed = input.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : undefined; // undefined signals invalid
}

/** Format a nullable number for a text input. */
export function coordToInput(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

/**
 * Build a PATCH payload containing only the fields that actually changed
 * between `original` and `next`. Arrays are compared by value.
 */
export function diffPatch<T extends Record<string, unknown>>(
  original: T,
  next: Partial<T>
): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    const a = original[key];
    const b = next[key];
    if (Array.isArray(a) && Array.isArray(b)) {
      if (a.length !== b.length || a.some((v, i) => v !== b[i])) {
        out[key] = b as T[keyof T];
      }
    } else if (a !== b) {
      out[key] = b as T[keyof T];
    }
  }
  return out;
}
