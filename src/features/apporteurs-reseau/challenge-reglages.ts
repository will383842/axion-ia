/**
 * Réglages des challenges (table `challenges_reglages`, une ligne par clé) et leur historique en
 * ajout seul (`challenges_historique`).
 *
 * Un challenge COPIE les valeurs à sa création : un changement ici ne touche jamais un challenge
 * publié ni une prime passée. Aucun de ces réglages ne porte une donnée d'apporteur.
 */
import { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import {
  DEFINITIONS_REGLAGES,
  prixMinimumJourneeCents,
  type CleReglage,
  type DefinitionReglage,
} from "./challenge-reglages-defaut";
import { eurosVersCentimes, jourValide, montantEnLettres } from "./challenge-regles";

export const CLES_REGLAGES = Object.keys(DEFINITIONS_REGLAGES) as CleReglage[];

/** Les réglages que le code lit vraiment aujourd'hui. Ajouter une clé ICI dans le lot qui la branche. */
export const REGLAGES_LUS: readonly CleReglage[] = [
  "prix_net_minimum_cents",
  "carence_jours",
  "marches_max",
  "plafond_annuel_cents",
  "cout_production_journee_cents",
  "seuil_primes_sur_ca_pourcent",
  "seuil_verse_sur_ca_pourcent",
  "alerte_enveloppe_pourcent",
];

export function estCleReglage(cle: string): cle is CleReglage {
  return Object.hasOwn(DEFINITIONS_REGLAGES, cle);
}

const definition = (cle: CleReglage): DefinitionReglage => DEFINITIONS_REGLAGES[cle];

/** La saisie de la console (texte) → valeur stockée, ou un message lisible. */
export function validerValeurReglage(
  cle: CleReglage,
  brut: string,
): { ok: true; valeur: number | string } | { ok: false; erreur: string } {
  const d = definition(cle);
  const t = brut.trim();
  if (d.type === "date")
    return jourValide(t)
      ? { ok: true, valeur: t }
      : { ok: false, erreur: "Indiquez une date valide." };
  if (d.type === "euros") {
    const cents = eurosVersCentimes(t);
    return cents !== null && cents >= d.min && cents <= d.max
      ? { ok: true, valeur: cents }
      : { ok: false, erreur: "Indiquez un montant en euros, supérieur à 0." };
  }
  const n = /^\d{1,9}$/.test(t) ? Number(t) : Number.NaN;
  return Number.isInteger(n) && n >= d.min && n <= d.max
    ? { ok: true, valeur: n }
    : { ok: false, erreur: `Indiquez un nombre entier de ${d.min} à ${d.max}.` };
}

/** Une valeur lue en base est-elle encore acceptable ? Sinon elle est ignorée. */
function valeurLisible(cle: CleReglage, v: unknown): v is number | string {
  const d = definition(cle);
  if (d.type === "date") return typeof v === "string" && jourValide(v);
  return typeof v === "number" && Number.isSafeInteger(v) && v >= d.min && v <= d.max;
}

export type OrigineReglage = "console" | "serveur" | "depart" | "absent";

export interface ReglageLu {
  cle: CleReglage;
  valeur: number | string | null;
  origine: OrigineReglage;
  modifieLe: Date | null;
  modifiePar: string | null;
  motif: string | null;
}

/** Tous les réglages : la console l'emporte, puis le serveur (prix minimum), puis le départ. */
export async function lireReglagesChallenges(): Promise<Record<CleReglage, ReglageLu>> {
  const lignes = await prisma.challengeReglage.findMany({
    select: { cle: true, valeur: true, modifieLe: true, modifiePar: true, motif: true },
  });
  const parCle = new Map(lignes.map((l) => [l.cle, l]));
  return Object.fromEntries(
    CLES_REGLAGES.map((cle) => {
      const l = parCle.get(cle);
      if (l && valeurLisible(cle, l.valeur))
        return [
          cle,
          {
            cle,
            valeur: l.valeur,
            origine: "console",
            modifieLe: l.modifieLe,
            modifiePar: l.modifiePar,
            motif: l.motif,
          },
        ];
      const serveur = cle === "prix_net_minimum_cents" ? prixMinimumJourneeCents() : null;
      const depart = definition(cle).defaut;
      const valeur = serveur ?? depart;
      const origine: OrigineReglage =
        serveur !== null ? "serveur" : depart !== null ? "depart" : "absent";
      return [cle, { cle, valeur, origine, modifieLe: null, modifiePar: null, motif: null }];
    }),
  ) as Record<CleReglage, ReglageLu>;
}

export const MOTIF_MAX = 300;

/** Pose un réglage et garde l'avant et l'après, dans une même transaction. */
export async function ecrireReglageChallenge(e: {
  cle: CleReglage;
  valeur: number | string;
  auteur: string;
  motif: string;
}): Promise<{ change: boolean }> {
  const motif = e.motif.trim();
  if (!motif || motif.length > MOTIF_MAX) throw new Error("réglage : motif obligatoire");
  const ecrire = () =>
    prisma.$transaction(
      async (tx) => {
        const avant = await tx.challengeReglage.findUnique({
          where: { cle: e.cle },
          select: { valeur: true },
        });
        if (avant && avant.valeur === e.valeur) return { change: false };
        const donnees = { valeur: e.valeur, modifiePar: e.auteur, modifieLe: new Date(), motif };
        await tx.challengeReglage.upsert({
          where: { cle: e.cle },
          create: { cle: e.cle, ...donnees },
          update: donnees,
        });
        await tx.challengeHistorique.create({
          data: {
            objetType: "reglage",
            objetId: e.cle,
            avant: avant ? { valeur: avant.valeur } : Prisma.JsonNull,
            apres: { valeur: e.valeur },
            auteur: e.auteur,
            motif,
          },
        });
        return { change: true };
      },
      { isolationLevel: "Serializable" },
    );
  // Double clic ou deux personnes : le conflit d'écriture est rejoué une fois, qui lit la valeur posée.
  return ecrire().catch((err: unknown) => {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "P2034" || code === "P2002") return ecrire();
    throw err;
  });
}

/** La valeur telle que la console l'affiche. */
export function texteReglage(cle: CleReglage, valeur: number | string | null): string {
  if (valeur === null) return "Non réglé";
  const d = definition(cle);
  if (d.type === "euros" && typeof valeur === "number") return `${montantEnLettres(valeur)} HT`;
  if (d.type === "date" && typeof valeur === "string") return valeur.split("-").reverse().join("/");
  return d.type === "pourcent" ? `${valeur} %` : String(valeur);
}

/**
 * Plafond annuel : une ALERTE pour la personne qui valide, jamais un refus ni une prime réduite.
 * `null` : rien à signaler, ou aucun plafond réglé.
 */
export function alertePlafondAnnuel(e: {
  dejaValideCents: number;
  primeCents: number;
  plafondCents: number | null;
}): string | null {
  if (e.plafondCents === null) return null;
  const total = e.dejaValideCents + e.primeCents;
  if (total <= e.plafondCents) return null;
  return `Avec cette prime, l'apporteur atteint ${montantEnLettres(total)} HT sur l'année, au-delà du plafond de ${montantEnLettres(e.plafondCents)} HT. La prime gagnée n'est pas réduite.`;
}
