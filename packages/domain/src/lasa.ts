/**
 * Look-alike / sound-alike (LASA) defences (gap analysis §2.5).
 * The list is curated by the pharmacist lead; this module only renders it.
 * Tall Man lettering is one layer; scan-to-verify and bold strength are others.
 */

export interface LasaEntry {
  /** Lowercase name as stored, e.g. "glipizide". */
  name: string;
  /** Tall Man display form, e.g. "glipiZIDE". Must equal `name` ignoring case. */
  display: string;
  /** Names in the same group are confusable with each other. */
  group: string;
}

export interface LasaIndex {
  byName: ReadonlyMap<string, LasaEntry>;
}

export function buildLasaIndex(entries: readonly LasaEntry[]): LasaIndex {
  const byName = new Map<string, LasaEntry>();
  for (const e of entries) {
    if (e.display.toLowerCase() !== e.name.toLowerCase()) {
      throw new Error(`Tall Man form "${e.display}" does not match "${e.name}"`);
    }
    byName.set(e.name.toLowerCase(), e);
  }
  return { byName };
}

export interface DisplayName {
  text: string;
  isLasa: boolean;
  group?: string;
}

/** Render a name in Tall Man form when it is on the curated list. */
export function displayName(name: string, index: LasaIndex): DisplayName {
  const entry = index.byName.get(name.trim().toLowerCase());
  return entry ? { text: entry.display, isLasa: true, group: entry.group } : { text: name, isLasa: false };
}

/**
 * Names in the result list that share a LASA group with another shown result.
 * The UI shows both with a "check name and strength" badge and never auto-selects.
 */
export function confusablePairsInResults(names: readonly string[], index: LasaIndex): Set<string> {
  const byGroup = new Map<string, string[]>();
  for (const n of names) {
    const e = index.byName.get(n.trim().toLowerCase());
    if (e) byGroup.set(e.group, [...(byGroup.get(e.group) ?? []), n]);
  }
  const flagged = new Set<string>();
  for (const members of byGroup.values()) if (members.length > 1) members.forEach((m) => flagged.add(m));
  return flagged;
}

/** Pick-time scan verification: the scanned code must belong to the selected pack. */
export function verifyPickScan(selectedPackCodes: readonly string[], scanned: string): "match" | "mismatch" {
  // Compare as strings: barcodes keep leading zeros.
  return selectedPackCodes.includes(scanned.trim()) ? "match" : "mismatch";
}
