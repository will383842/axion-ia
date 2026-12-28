/**
 * Réseau d'apporteurs — la DÉCLARATION D'ENTREPRISE par formulaire (contrat v2, art. 3.2).
 *
 * Règles PURES (aucun accès base, aucun `server-only`, aucune dépendance lourde : lues par le navigateur) : le même schéma sert la validation
 * côté serveur ET dans le navigateur. Champs obligatoires (décision de Will du 09/12/2026, qui
 * prolongent l'article 3.2) : identification de l'entreprise, SIRET et ADRESSE de l'établissement,
 * PRÉNOM et NOM de la personne rencontrée (séparés), sa fonction, son e-mail ET sa « ligne directe
 * ou portable », et la date du contact (jamais dans le futur).
 */

import { z } from "zod";

import { luhnValid } from "@/lib/siret";
import { telephoneEstLisible } from "@/lib/telephone";

import { ORIGINES_ADRESSE } from "./origines-adresse";
/** 14 chiffres et clé de Luhn (module pur, lisible par le navigateur). */
const siretValide = (s: string): boolean => /^\d{14}$/.test(s) && luhnValid(s);

// Aucun plafond par apporteur : le contrat (art. 3.7) n'en connaît aucun, et nulle suspension ne
// peut reposer sur le nombre de déclarations. Seule la limite par adresse IP hachée (anti-robot,
// côté route) subsiste.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_POSTAL = /^\d{5}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** « AAAA-MM-JJ » de ce jour en heure de Paris. */
export function aujourdhuiParis(maintenant: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(maintenant);
}

/** La date existe-t-elle au calendrier, et n'est-elle ni future ni antérieure à 2020 ? */
export function dateContactValide(brut: string, maintenant: Date): boolean {
  if (!DATE.test(brut)) return false;
  const d = new Date(`${brut}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== brut) return false;
  return brut >= "2020-01-01" && brut <= aujourdhuiParis(maintenant);
}

const texte = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

export function schemaDeclaration(maintenant: Date) {
  return z.object({
    // Contrat 2.6 : le SIRET de l'établissement visité (le SIREN en est déduit).
    siret: z
      .string()
      .transform((v) => v.replace(/\s+/g, ""))
      .refine(siretValide, "Ce numéro SIRET n'est pas valide : vérifiez les 14 chiffres."),
    denomination: texte(2, 250, "Indiquez le nom de l'entreprise."),
    adresseRue: texte(3, 200, "Indiquez l'adresse de l'entreprise (numéro et rue)."),
    adresseCodePostal: z
      .string()
      .trim()
      .refine((v) => CODE_POSTAL.test(v), "Le code postal doit avoir 5 chiffres."),
    adresseVille: texte(2, 100, "Indiquez la ville de l'entreprise."),
    // D'où vient l'adresse : prérempli par le registre, retouché par l'apporteur, ou écrit par lui.
    adresseOrigine: z.enum(ORIGINES_ADRESSE, { message: "Rechargez la page, puis recommencez." }),
    personnePrenom: texte(2, 75, "Indiquez le prénom de la personne rencontrée."),
    personneNomFamille: texte(2, 75, "Indiquez le nom de famille de la personne rencontrée."),
    personneFonction: texte(2, 150, "Indiquez son poste dans l'entreprise."),
    personneEmail: z
      .string()
      .trim()
      .max(254, "Cette adresse e-mail n'est pas valide.")
      .refine((v) => EMAIL.test(v), "Cette adresse e-mail n'est pas valide."),
    personneTelephone: z
      .string()
      .trim()
      // Facultatif (décision de Will, 10/12/2026) : vide accepté, sinon mêmes règles qu'avant.
      .refine(
        (v) => v === "" || telephoneEstLisible(v),
        "Ce numéro n'est pas valide. Exemples : 06 39 98 12 34 ou +212 6 61 23 45 67.",
      ),
    dateContact: z
      .string()
      .trim()
      .refine(
        (v) => dateContactValide(v, maintenant),
        "Indiquez la date du contact (pas dans le futur).",
      ),
  });
}

/** Un ancien onglet (formulaire d'avant) : rien n'est enregistré, la personne recharge la page. */
export const MESSAGE_FORMULAIRE_CHANGE =
  "Le formulaire a changé : rechargez la page, puis remplissez-le de nouveau.";

/** L'adresse d'une ligne, telle qu'on la range et l'affiche : « 12 rue des Fleurs, 75001 Paris ». */
export function composerAdresse(rue: string, codePostal: string, ville: string): string {
  return `${rue.trim()}, ${codePostal.trim()} ${ville.trim()}`;
}

/** L'adresse d'un établissement, découpée pour les trois champs du formulaire. */
export interface AdresseDecoupee {
  rue: string;
  codePostal: string;
  ville: string;
}

/**
 * L'adresse que le registre donne en une ligne (« 12 RUE DES FLEURS 75001 PARIS »), découpée en rue,
 * code postal et ville. `null` si le registre ne la donne pas complète : l'apporteur la saisit.
 */
export function decouperAdresseRegistre(
  adresse: string | null | undefined,
  codePostal: string | null | undefined,
  ville: string | null | undefined,
): AdresseDecoupee | null {
  const a = (adresse ?? "").replace(/\s+/g, " ").trim();
  const cp = (codePostal ?? "").trim();
  const v = (ville ?? "").replace(/\s+/g, " ").trim();
  if (!a || !CODE_POSTAL.test(cp) || !v) return null;
  const fin = ` ${cp} ${v}`.toLowerCase();
  const rue = a.toLowerCase().endsWith(fin) ? a.slice(0, a.length - fin.length).trim() : a;
  return rue ? { rue, codePostal: cp, ville: v } : null;
}

export type DeclarationValide = z.infer<ReturnType<typeof schemaDeclaration>>;

/** Première erreur lisible, ou la déclaration nettoyée. */
export function validerDeclaration(
  brut: Record<string, unknown>,
  maintenant: Date,
): { ok: true; valeur: DeclarationValide } | { ok: false; message: string; champ?: string } {
  // Un onglet resté ouvert sur l'ancien formulaire n'envoie ni prénom ni nom de famille : on le dit.
  if (brut.personnePrenom === undefined && brut.personneNomFamille === undefined)
    return { ok: false, message: MESSAGE_FORMULAIRE_CHANGE };
  const entree: Record<string, string> = {};
  for (const k of [
    "siret",
    "denomination",
    "adresseRue",
    "adresseCodePostal",
    "adresseVille",
    "adresseOrigine",
    "personnePrenom",
    "personneNomFamille",
    "personneFonction",
    "personneEmail",
    "personneTelephone",
    "dateContact",
  ]) {
    const v = brut[k];
    entree[k] = typeof v === "string" ? v : "";
  }
  const r = schemaDeclaration(maintenant).safeParse(entree);
  if (r.success) return { ok: true, valeur: r.data };
  const faute = r.error.issues[0];
  return {
    ok: false,
    message: faute?.message ?? "Vérifiez les champs.",
    ...(faute?.path[0] ? { champ: String(faute.path[0]) } : {}),
  };
}
