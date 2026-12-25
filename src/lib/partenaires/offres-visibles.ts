/**
 * Décisions pures du parrainage : quoi afficher, quand. `maintenant` est injecté (aucune horloge ici),
 * aucun accès base ni cache.
 */
import {
  OFFRES_PARRAINAGE,
  OFFRE_SYSTEME_IO,
  type OffrePartenaire,
} from "@/content/partenaires/offres";

export type ModeParrainage = "aucun" | "solo" | "duo";

const JOUR_MS = 86_400_000;
export const DELAI_PRIME_JOURS = 60;
const REPERE_VALIDE = /^[a-z0-9-]{1,40}$/;

export function offresVisibles(): readonly OffrePartenaire[] {
  return [...OFFRES_PARRAINAGE]
    .filter((o) => o.actif && o.lien.startsWith("https://"))
    .sort((a, b) => a.ordre - b.ordre);
}

/** « solo » = Finom seul, tant que le lien BoursoBank est vide ; « duo » dès que les deux liens existent. */
export function modeParrainage(): ModeParrainage {
  const n = offresVisibles().length;
  return n >= 2 ? "duo" : n === 1 ? "solo" : "aucun";
}

/** Prime à citer, ou `null` si elle n’a pas été vérifiée depuis plus de 60 jours (ou jamais). */
export function primeAffichable(o: OffrePartenaire, maintenant: Date): number | null {
  if (o.prime === null || o.primeVerifieeLe === null) return null;
  const verifiee = Date.parse(`${o.primeVerifieeLe}T00:00:00Z`);
  if (Number.isNaN(verifiee)) return null;
  const age = (maintenant.getTime() - verifiee) / JOUR_MS;
  return age > DELAI_PRIME_JOURS ? null : o.prime;
}

/** Total des primes : non nul seulement en duo, avec deux primes affichables (430). */
export function totalPrimes(offres: readonly OffrePartenaire[], maintenant: Date): number | null {
  if (offres.length < 2) return null;
  let total = 0;
  for (const o of offres) {
    const p = primeAffichable(o, maintenant);
    if (p === null) return null;
    total += p;
  }
  return total;
}

export function dateLongueFr(dateIso: string): string {
  return new Date(`${dateIso}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Ligne légale UNIQUE sous un encart de parrainage : nature du lien, émetteur(s) de l’offre, puis liens vers les
 * conditions. Aucune date, aucune mention de la prime.
 * Solo : « Lien de parrainage · offre de Finom Payments B.V., » + « conditions sur le site Finom ».
 * Duo : « Liens de parrainage · offres de Finom Payments B.V. et de BoursoBank, » + « conditions sur le site Finom »
 * et « sur le site BoursoBank ».
 */
export function ligneLegale(offres: readonly OffrePartenaire[]): {
  debut: string;
  liens: ReadonlyArray<{ url: string; texte: string }>;
} {
  const plusieurs = offres.length > 1;
  const emetteurs = offres.map((o) => o.emetteur).join(" et de ");
  return {
    debut: `${plusieurs ? "Liens de parrainage · offres" : "Lien de parrainage · offre"} de ${emetteurs}, `,
    liens: offres.map((o, i) => ({
      url: o.conditionsUrl,
      texte: i === 0 ? `conditions sur le site ${o.nom}` : `sur le site ${o.nom}`,
    })),
  };
}

/** Petite ligne de l’encart Systeme.io. */
export function ligneReserveSystemeIo(): string {
  return `Offre en vigueur au ${dateLongueFr(OFFRE_SYSTEME_IO.dateOffre)}, sous réserve de modification par ${OFFRE_SYSTEME_IO.nom} · lien d’affiliation`;
}

/** Petite mention de date de l’offre BoursoBank (nom et date viennent de la config unique). */
export function ligneReserveBoursoBank(o: OffrePartenaire): string | null {
  if (o.id !== "boursobank" || o.primeVerifieeLe === null) return null;
  return `Offre en vigueur au ${dateLongueFr(o.primeVerifieeLe)}, sous réserve de modification par ${o.nom}.`;
}

/** Classes Plausible d’un clic partenaire ; repère hors `^[a-z0-9-]{1,40}$` → chaîne vide. */
export function classeEvenementPartenaire(id: string, place: string): string {
  if (!REPERE_VALIDE.test(id) || !REPERE_VALIDE.test(place)) return "";
  return `plausible-event-name=Partenaire+clic plausible-event-partenaire=${id} plausible-event-place=${place}`;
}

/** Faux seulement si `PARRAINAGE_BLOC` vaut « off ». */
export function parrainageActif(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["PARRAINAGE_BLOC"] !== "off";
}
