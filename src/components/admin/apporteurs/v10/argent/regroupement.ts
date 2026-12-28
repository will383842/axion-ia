/**
 * Console V10 — Argent : les 7 statuts de commission regroupés en 5 onglets (lecture pure).
 * À qualifier · À verser · Suspendues (Attente vigilance) · Versées · Autres
 * (Reprises, Annulées, Retenues). Aucune commission perdue ni comptée deux fois : chaque statut
 * appartient à UN onglet. Les 7 valeurs de `?statut=` restent lisibles (anciens liens).
 */
import { MOTS_RESEAU } from "@/features/apporteurs-reseau/mots-reseau";
import type { StatutCommissionApporteur } from "../../../../../../prisma/generated/client";

export type OngletCommissionV10 =
  "a_qualifier" | "due" | "en_attente_vigilance" | "versee" | "autres";

export type ComptesParStatut = Readonly<Record<StatutCommissionApporteur, number>>;

export const STATUTS_AUTRES: ReadonlyArray<StatutCommissionApporteur> = [
  "reprise",
  "annulee",
  "retenue",
];

/** Nom de chaque statut regroupé dans « Autres ». */
export const LIBELLE_AUTRES: Readonly<Record<string, string>> = {
  reprise: "Reprises",
  annulee: "Annulées",
  retenue: "Retenues",
};

export const ONGLETS_V10: ReadonlyArray<{
  cle: OngletCommissionV10;
  libelle: string;
  statuts: ReadonlyArray<StatutCommissionApporteur>;
}> = [
  { cle: "a_qualifier", libelle: "À qualifier", statuts: ["a_qualifier"] },
  { cle: "due", libelle: MOTS_RESEAU.aVerser, statuts: ["due"] },
  {
    cle: "en_attente_vigilance",
    libelle: "Suspendues (Attente vigilance)",
    statuts: ["en_attente_vigilance"],
  },
  { cle: "versee", libelle: "Versées", statuts: ["versee"] },
  { cle: "autres", libelle: "Autres", statuts: STATUTS_AUTRES },
];

export function ongletDe(statut: StatutCommissionApporteur): OngletCommissionV10 {
  return ONGLETS_V10.find((o) => o.statuts.includes(statut))!.cle;
}

export function sommeParOnglet(comptes: ComptesParStatut): Record<OngletCommissionV10, number> {
  const r = {} as Record<OngletCommissionV10, number>;
  for (const o of ONGLETS_V10) r[o.cle] = o.statuts.reduce((a, s) => a + comptes[s], 0);
  return r;
}

/**
 * `?statut=autres` n'est pas un statut réel : il ouvre le premier des trois statuts qui a des
 * lignes (Reprises par défaut). Tout autre texte est rendu tel quel, la page retombe sur son
 * onglet par défaut s'il est inconnu.
 */
export function statutDemande(
  brut: string | undefined,
  comptes: ComptesParStatut,
): string | undefined {
  if (brut !== "autres") return brut;
  return STATUTS_AUTRES.find((s) => comptes[s] > 0) ?? STATUTS_AUTRES[0];
}
