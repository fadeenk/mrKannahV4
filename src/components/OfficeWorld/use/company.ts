import type { Vector3 } from "three";
import { gapBetween, type Target } from "./boxes.ts";

const TOGETHER = 0.15;

export function companiesOf<T extends Target>(targets: readonly T[]): ReadonlyMap<T, readonly T[]> {
  const found = new Map<T, readonly T[]>();
  for (const first of targets) {
    if (found.has(first)) continue;
    const company = [first];
    for (const member of company)
      for (const other of targets)
        if (!company.includes(other) && gapBetween(member, other) < TOGETHER) company.push(other);
    if (company.length > 1) for (const member of company) found.set(member, company);
  }
  return found;
}

export function inReadingOrder<T extends Target>(company: readonly T[], view: Vector3): T[] {
  const [axis, sign] = Math.abs(view.x) > Math.abs(view.z) ? [2, Math.sign(view.x)] : [0, -Math.sign(view.z) || 1];
  const rows: T[][] = [];
  for (const it of [...company].sort((a, b) => b.at[1] - a.at[1])) {
    const row = rows[rows.length - 1];
    if (row && it.at[1] > row[0].at[1] - row[0].half[1]) row.push(it);
    else rows.push([it]);
  }
  return rows.flatMap((row) => row.sort((a, b) => sign * (a.at[axis] - b.at[axis])));
}

export function neighbour<T>(order: readonly T[], from: T, by: 1 | -1): T {
  return order[(order.indexOf(from) + by + order.length) % order.length];
}
