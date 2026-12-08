/**
 * G6 · Choix des pages témoins. Déterministe : les pages sont triées par empreinte de leur adresse,
 * donc LES MÊMES pages reviennent d'une mise en ligne à l'autre tant qu'elles restent dans les plans.
 * Chaque plan de pages reçoit une part proportionnelle à sa taille (au moins une page).
 */
import { createHash } from "node:crypto";

import { NB_TEMOINS } from "./types";

const empreinte = (s: string): string => createHash("sha1").update(s).digest("hex");

/**
 * `plans` : plan → adresses. Rend `total` adresses au plus, réparties au prorata (plus fort reste), au
 * moins une par plan non vide tant que `total` le permet, sans doublon.
 */
export function choisirTemoins(
  plans: ReadonlyMap<string, ReadonlyArray<string>>,
  total: number = NB_TEMOINS,
): string[] {
  const vus = new Set<string>();
  const listes = [...plans.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([nom, urls]) => ({
      nom,
      urls: [...new Set(urls)]
        .filter((u) => !vus.has(u) && (vus.add(u), true))
        .sort((a, b) => empreinte(a).localeCompare(empreinte(b))),
    }))
    .filter((p) => p.urls.length > 0);
  // Plus de plans que de pages demandées : on garde les plus gros (une page par plan au plus).
  if (listes.length > total) {
    listes.sort((a, b) => b.urls.length - a.urls.length || a.nom.localeCompare(b.nom));
    listes.length = total;
    listes.sort((a, b) => a.nom.localeCompare(b.nom));
  }
  const nb = listes.reduce((s, p) => s + p.urls.length, 0);
  if (nb <= total) return listes.flatMap((p) => p.urls);
  const parts = listes.map((p) => {
    const exact = (p.urls.length / nb) * total;
    return { p, n: Math.max(1, Math.floor(exact)), reste: exact - Math.floor(exact) };
  });
  let attribue = parts.reduce((s, x) => s + x.n, 0);
  for (const x of [...parts].sort((a, b) => b.reste - a.reste || a.p.nom.localeCompare(b.p.nom))) {
    if (attribue >= total) break;
    if (x.n < x.p.urls.length) {
      x.n += 1;
      attribue += 1;
    }
  }
  // Trop attribué (beaucoup de petits plans à 1 page) : on retire aux plus gros.
  for (const x of [...parts].sort((a, b) => b.n - a.n)) {
    while (attribue > total && x.n > 1) {
      x.n -= 1;
      attribue -= 1;
    }
  }
  return parts.flatMap((x) => x.p.urls.slice(0, x.n));
}
