/**
 * Photo licences. Every photo under public/images/photos was taken from Openverse with a licence that allows
 * commercial use (CC0, Public Domain Mark, CC BY, CC BY-SA). CC BY/BY-SA require attribution: the /credits page
 * lists every photo, and captions near a photo use `credit()`. Photos were only resized (and one cropped), which
 * we state on /credits. Adding a photo? Add it here with its source and licence first.
 */
import data from "./photo-credits.json";

export interface Credit {
  file: string;
  alt: string;
  title: string | null;
  creator: string | null;
  creator_url: string | null;
  license: string;
  license_url: string | null;
  source: string | null;
  width: number;
  height: number;
  modified: string;
}

export const CREDITS = data as Record<string, Credit>;

export function licenceName(c: Credit): string {
  const [code, version] = c.license.split(" ");
  if (code === "cc0") return "CC0 (public domain)";
  if (code === "pdm") return "Public Domain Mark";
  return `CC ${code!.toUpperCase()} ${version ?? ""}`.trim();
}

/** Short caption text, e.g. "Photo: RIGHT TO HEALTH, CC BY 2.0". */
export function credit(name: string): string {
  const c = CREDITS[name];
  if (!c) throw new Error(`No licence recorded for photo "${name}"`);
  return `Photo: ${c.creator ?? "unknown author"}, ${licenceName(c)}`;
}

export function photo(name: string): string {
  if (!CREDITS[name]) throw new Error(`No licence recorded for photo "${name}"`);
  return `/images/photos/${name}.jpg`;
}
