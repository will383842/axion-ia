/**
 * Outils des tests « clé éteinte / clé allumée » des pages prestations (V3b). Le test rend la MÊME page avec
 * `pageNouvelle` à faux, puis à vrai, et compare ce qui compte pour le maillage et le référencement.
 * Les modules de page sont importés APRÈS avoir posé l'interrupteur de test (`globalThis.__REFONTE_ALLUMEE`).
 */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

declare global {
  var __REFONTE_ALLUMEE: boolean | undefined;
}

export function allumer(valeur: boolean): void {
  globalThis.__REFONTE_ALLUMEE = valeur;
}

const decoder = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&apos;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ");

/** Tous les href internes (sans origine, sans ancre), dédoublonnés. */
export function liensDe(html: string): string[] {
  const hrefs = [...html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map((m) => decoder(m[1]!));
  const propres = hrefs
    .filter((h) => h.startsWith("/") || h.startsWith("https://axion-ia.com"))
    .map((h) => h.replace(/^https:\/\/axion-ia\.com/, "").replace(/#.*$/, ""))
    .filter((h) => h !== "");
  return [...new Set(propres)].sort();
}

/** Forme canonique d'un lien : sans préfixe de langue, sans « / » final. */
export function forme(h: string): string {
  const [chemin, requete] = h.split("?");
  const c = (chemin ?? "").replace(/^\/fr(?=\/|$)/, "").replace(/\/$/, "") || "/";
  return requete ? `${c}?${requete}` : c;
}

/**
 * Liens de l'ancienne page absents de la nouvelle. Un lien ancien SANS requête est retrouvé même si le nouveau en
 * porte une (`/appel` → `/appel?depuis=…`) ; un lien ancien AVEC objet doit se retrouver à l'identique.
 */
export function manquants(ancien: string[], nouveau: string[]): string[] {
  const n = new Set(nouveau.map(forme));
  const chemins = new Set(nouveau.map((h) => forme(h).split("?")[0]!));
  return ancien.map(forme).filter((h) => (h.includes("?") ? !n.has(h) : !chemins.has(h)));
}

export function typesJsonLd(html: string): string[] {
  const blocs = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)];
  const types: string[] = [];
  const marche = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(marche);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      const t = o["@type"];
      if (typeof t === "string") types.push(t);
      else if (Array.isArray(t)) types.push(...(t as string[]));
      Object.values(o).forEach(marche);
    }
  };
  for (const b of blocs) {
    try {
      marche(JSON.parse(decoder(b[1]!).replace(/\\u003c/g, "<")));
    } catch {
      /* bloc illisible : ignoré */
    }
  }
  return types;
}

export const nombre = (types: string[], t: string): number => types.filter((x) => x === t).length;

/**
 * Feuilles de PAGE écrites dans un HTML rendu, dans l'ordre : la valeur de chaque `data-feuille` (`<style>` en ligne,
 * ou `<link>` de repli). Une feuille de page n'est plus dédoublonnée par React : écrite deux fois, elle apparaît deux fois.
 */
export const feuillesDe = (html: string): string[] =>
  [...html.matchAll(/<(?:style|link)\b[^>]*\bdata-feuille="([^"]+)"/g)].map((m) => m[1] ?? "");

/** Valeurs présentes plus d'une fois (chacune citée une fois). */
export const doublons = (valeurs: string[]): string[] => [
  ...new Set(valeurs.filter((v, i) => valeurs.indexOf(v) !== i)),
];

export function texteVisible(html: string): string {
  return decoder(
    html
      .replace(/<script[\s\S]*?<\/script>/g, " ")
      .replace(/<style[\s\S]*?<\/style>/g, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

export const rendu = (n: ReactNode): string => renderToStaticMarkup(<>{n}</>);

export function titreEtDescription(meta: { title?: unknown; description?: unknown }): {
  titre: string;
  description: string;
} {
  const t = meta.title;
  const titre =
    typeof t === "string"
      ? t
      : t && typeof t === "object" && "absolute" in t
        ? String((t as { absolute: unknown }).absolute)
        : String(t ?? "");
  return { titre, description: String(meta.description ?? "") };
}
