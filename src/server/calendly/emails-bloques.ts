import { createHash } from "node:crypto";

/**
 * Adresses interdites de réservation, décision du 07/12/2026 ;
 * ajouter un haché SHA-256 (hex, minuscules) par ligne.
 *
 * Jamais d'adresse en clair dans le dépôt : c'est une donnée personnelle.
 * Le haché porte sur l'adresse NORMALISÉE (voir `normaliserEmail`).
 */
export const EMAILS_BLOQUES_SHA256: ReadonlySet<string> = new Set([
  "2a1b24012813d74e9df950507e24ef7e5eea1e20483f993c3348e8e26a76336f",
  "1de1670e0184db74ce14a38d63645b6550a3a2281bc46e9223f21ad1bfe13215", // adresse de test (example.com), utilisée par les tests
]);

/** Date de la décision, pour les listes en dur (la liste en base aura la sienne). */
const DEPUIS_LISTE_EN_DUR = new Date("2026-12-07T00:00:00.000Z");

/**
 * trim, minuscules, retrait de « +étiquette » ; retrait des points de la partie
 * locale pour gmail.com / googlemail.com (mêmes boîtes pour Google).
 */
export function normaliserEmail(email: string): string {
  const brut = email.trim().toLowerCase();
  const arobase = brut.lastIndexOf("@");
  if (arobase < 1) return brut;
  let local = brut.slice(0, arobase);
  const domaine = brut.slice(arobase + 1);
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (domaine === "gmail.com" || domaine === "googlemail.com") local = local.replaceAll(".", "");
  return `${local}@${domaine}`;
}

/** Test synchrone sur la liste en dur. */
export function emailEstBloque(email: string): boolean {
  const h = createHash("sha256").update(normaliserEmail(email)).digest("hex");
  return EMAILS_BLOQUES_SHA256.has(h);
}

export type Interdiction = { interdit: false } | { interdit: true; id: null; depuis: Date };

/**
 * Point d'entrée UNIQUE des gardes. Asynchrone dès maintenant : la liste
 * viendra bientôt de la base (console), sans changer les appelants.
 */
export async function lireInterdiction(email: string): Promise<Interdiction> {
  if (emailEstBloque(email)) return { interdit: true, id: null, depuis: DEPUIS_LISTE_EN_DUR };
  return { interdit: false };
}
