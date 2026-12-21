// Assistants de dates en heure de Paris. PURS (aucune base). Jours « AAAA-MM-JJ ».
// Calcul sur dates civiles (UTC) : le fuseau n'intervient qu'à l'entrée, par `dayKeyInParis`.

import { dayKeyInParis } from "@/lib/calendar-grid";

const DEUX = (n: number): string => String(n).padStart(2, "0");

/** Le jour de Paris de l'instant `maintenant` (à figer UNE fois par requête). */
export function aujourdhuiParis(maintenant: Date): string {
  return dayKeyInParis(maintenant);
}

/** Premier et dernier jour du mois (`mois` de 1 à 12), « AAAA-MM-JJ ». */
export function bornesMois(annee: number, mois: number): { debut: string; fin: string } {
  const dernier = new Date(Date.UTC(annee, mois, 0)).getUTCDate();
  const base = `${String(annee).padStart(4, "0")}-${DEUX(mois)}`;
  return { debut: `${base}-01`, fin: `${base}-${DEUX(dernier)}` };
}

/** Le lundi de la semaine du `jour` donné (« AAAA-MM-JJ »). Entrée invalide : renvoyée telle quelle. */
export function debutSemaineLundi(jour: string): string {
  const d = new Date(`${jour}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return jour;
  const decalage = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - decalage);
  return d.toISOString().slice(0, 10);
}

/** Ajoute `n` jours (entier, négatif permis) à un jour « AAAA-MM-JJ ». Entrée invalide : renvoyée telle quelle. */
export function ajouteJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return jour;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entre deux jours « AAAA-MM-JJ » (b − a). */
export function ecartJours(a: string, b: string): number {
  return Math.round(
    (new Date(`${b}T00:00:00.000Z`).getTime() - new Date(`${a}T00:00:00.000Z`).getTime()) /
      86_400_000,
  );
}

/** Décalage de Paris (en minutes, +60 l'hiver, +120 l'été) à l'instant `t`. */
function decalageParisMinutes(t: Date): number {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(t);
  const v = (type: string): number => Number(p.find((x) => x.type === type)?.value ?? "0");
  const local = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"));
  return Math.round((local - Math.floor(t.getTime() / 60_000) * 60_000) / 60_000);
}

/**
 * L'instant (UTC) où commence le jour de Paris `jour` (« AAAA-MM-JJ »), c'est-à-dire 00:00 à Paris :
 * 23:00 UTC la veille l'hiver, 22:00 UTC la veille l'été. Jamais minuit UTC.
 */
export function minuitParisEnUtc(jour: string): Date {
  const base = new Date(`${jour}T00:00:00.000Z`);
  if (Number.isNaN(base.getTime())) throw new Error(`jour invalide : ${jour}`);
  // Deux passes : le décalage se lit à l'instant visé, pas à celui de départ (bascule d'heure).
  let t = new Date(base.getTime() - decalageParisMinutes(base) * 60_000);
  t = new Date(base.getTime() - decalageParisMinutes(t) * 60_000);
  return t;
}
