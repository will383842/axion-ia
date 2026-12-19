/**
 * Réseau d'apporteurs — l'option d'appel d'une demande `appel_v4` OCCUPE-t-elle un périmètre ?
 *
 * Fondations seulement : aucune ligne `appel_v4` n'existe et rien n'en crée. Ce module est lu par les
 * gardes d'occupation (`perimetreOccupe`, entreprise libre, « Bien reçu », file d'attente) pour que
 * « libre » ne soit jamais annoncé pendant une option, et il porte les trois outils dont l'écrivain
 * aura besoin : le verrou, le traducteur d'erreur de l'index unique, la liste des états occupants.
 *
 * Atteint par le WORKER : aucun `server-only`. On ne nomme jamais l'autre apporteur : le résultat est
 * un booléen.
 */

import type { Prisma } from "../../../prisma/generated/client";

import { memePerimetre, type Etablissement } from "./etablissement-presentation";

/** Régime des demandes à appel réel (texte fermé, colonne `regime`). */
export const REGIME_APPEL_V4 = "appel_v4";

/**
 * États de `appel_etat` qui OCCUPENT la place. SOURCE UNIQUE, comparée par un test au SQL de l'index
 * partiel unique `team_member_demandes_une_option_par_siret` : les deux listes ne se séparent jamais.
 */
export const APPEL_ETATS_OCCUPANT = ["option", "essai"] as const;
export type EtatAppelOccupant = (typeof APPEL_ETATS_OCCUPANT)[number];

/** Nom de l'index partiel unique : une option ou un essai par établissement. */
export const INDEX_UNE_OPTION_PAR_SIRET = "team_member_demandes_une_option_par_siret";
/** Nom de l'index unique contre le double envoi d'une déclaration d'appel. */
export const INDEX_CLE_ENVOI = "team_member_demande_appels_demande_id_cle_envoi_key";

/** Le client minimal dont a besoin la lecture : le client global OU celui d'une transaction. */
export type DbOptionAppel = {
  teamMemberDemande: Pick<Prisma.TeamMemberDemandeDelegate, "findMany">;
};

const net = (v: string | null | undefined): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t === "" ? null : t;
};

/**
 * Une AUTRE demande `appel_v4` du même périmètre est-elle en option ou en essai, sans reprise ?
 *
 * · L'heure de fin (`appel_jusqu_at`) n'est PAS regardée : une option échue GARDE la place tant que son état n'a pas
 *   quitté `option`/`essai` (c'est ce que fait l'index partiel). `maintenant` est accepté pour la symétrie des
 *   gardes d'occupation mais ne filtre rien.
 * · Une demande reprise (`reprise_at` renseigné) ne retient plus rien.
 * · Jugement par établissement (`memePerimetre`) ; deux valeurs vides ne sont JAMAIS égales : sans SIREN
 *   des deux côtés, rien n'est comparé, et un apporteur vide n'est pas « le même » qu'un autre vide.
 * · Toutes les lectures passent par `tx`.
 */
export async function optionAppelOccupe(
  tx: DbOptionAppel,
  e: {
    siren: string | null;
    siret: string | null;
    saufApporteurId?: string | null;
    saufDemandeId?: string | null;
    maintenant?: Date;
  },
): Promise<boolean> {
  const siren = net(e.siren) ?? (net(e.siret) ? net(e.siret)!.slice(0, 9) : null);
  if (!siren || !/^\d{9}$/.test(siren)) return false;
  const moi: Etablissement = { siret: net(e.siret), entreprise: net(e.siret) === null, exclus: [] };
  const sauf = net(e.saufApporteurId);
  const saufDemande = net(e.saufDemandeId);
  // Délégué absent (copie partielle d'un client de test) : aucune option lisible, jamais une erreur.
  // Délégué absent (copie partielle d'un client de test) : aucune option lisible, jamais une erreur.
  if (typeof tx.teamMemberDemande?.findMany !== "function") return false;
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: REGIME_APPEL_V4,
      appelEtat: { in: [...APPEL_ETATS_OCCUPANT] },
      repriseAt: null,
      // Un SIREN seul, ou un SIRET qui commence par lui (l'index unique ne regarde que `siret`) : un écrivain qui
      // n'alimente que l'une des deux colonnes occupe quand même la place.
      OR: [{ siren }, { siret: { startsWith: siren } }],
      ...(saufDemande ? { id: { not: saufDemande } } : {}),
      // `not` seul écarterait aussi les lignes SANS apporteur (NULL <> x n'est pas vrai) : un vide n'est jamais « le même ».
      ...(sauf ? { AND: [{ OR: [{ apporteurId: null }, { apporteurId: { not: sauf } }] }] } : {}),
    },
    select: { siret: true },
    take: 100,
  });
  return lignes.some((l) =>
    memePerimetre(moi, { siret: net(l.siret), entreprise: false, exclus: [] }),
  );
}

/** Régime des demandes à offre de priorité (même texte que `REGIME_GARDE` de `garde-repository.ts`, sans l'importer). */
const REGIME_GARDE_V3 = "garde_v3";

/**
 * Une offre OU une option d'un autre (ou, sans `saufApporteurId`, de n'importe qui) est-elle ouverte sur le périmètre ?
 *
 * · offre ouverte : régime dans `regimes`, pas reprise, promesse client posée et heure limite à venir ;
 * · option ouverte : état `option`/`essai`, même échue (elle garde la place, comme l'index partiel) ;
 * · jugement par établissement ; un apporteur vide n'est jamais « le même » qu'un autre vide ;
 * · tout passe par `tx` ; un délégué absent (copie partielle de test) ne lit rien.
 * Booléen seulement : on ne nomme jamais l'occupant.
 */
export async function offreOuOptionOuverte(
  tx: DbOptionAppel,
  e: {
    siren: string | null;
    /** SIRET du périmètre ; `null` = toute l'entreprise. */
    siret: string | null;
    regimes?: readonly string[];
    saufApporteurId?: string | null;
    saufDemandeId?: string | null;
    maintenant: Date;
  },
): Promise<boolean> {
  const siren = net(e.siren) ?? (net(e.siret) ? net(e.siret)!.slice(0, 9) : null);
  if (!siren || !/^\d{9}$/.test(siren)) return false;
  // Délégué absent : on ne peut pas prouver que le périmètre est libre. Erreur = échec fermé chez l'appelant.
  if (typeof tx.teamMemberDemande?.findMany !== "function")
    throw new Error("delegue teamMemberDemande absent");
  const moi: Etablissement = { siret: net(e.siret), entreprise: net(e.siret) === null, exclus: [] };
  const sauf = net(e.saufApporteurId);
  const saufDemande = net(e.saufDemandeId);
  const regimes = [...(e.regimes ?? [REGIME_GARDE_V3, REGIME_APPEL_V4])];
  const lignes = await tx.teamMemberDemande.findMany({
    where: {
      regime: { in: regimes },
      repriseAt: null,
      siren,
      // Un établissement précis ne dispute que son SIRET : filtré en base (la lecture est bornée à 100 lignes).
      ...(moi.siret !== null ? { siret: moi.siret } : {}),
      OR: [
        { promesseClientAt: { not: null }, gardeJusquAt: { gt: e.maintenant } },
        { regime: REGIME_APPEL_V4, appelEtat: { in: [...APPEL_ETATS_OCCUPANT] } },
      ],
      ...(saufDemande ? { id: { not: saufDemande } } : {}),
      ...(sauf ? { AND: [{ OR: [{ apporteurId: null }, { apporteurId: { not: sauf } }] }] } : {}),
    },
    select: { siret: true },
    take: 100,
  });
  return lignes.some((l) =>
    memePerimetre(moi, { siret: net(l.siret), entreprise: false, exclus: [] }),
  );
}

/**
 * L'entreprise de l'apporteur lui-même ? Même SIREN ; deux valeurs vides ne sont JAMAIS égales (un apporteur sans SIREN
 * connu n'est pas « le même » qu'une demande sans SIREN).
 */
export function memeEntrepriseQueLApporteur(
  sirenApporteur: string | null | undefined,
  sirenDemande: string | null | undefined,
): boolean {
  const a = net(sirenApporteur);
  const b = net(sirenDemande);
  return a !== null && b !== null && a === b;
}

/** Le client minimal du verrou : une transaction. */
export type DbVerrou = {
  $executeRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<number>;
};

export const cleVerrouSiren = (siren: string) => `apporteurs-siren:${siren}`;
export const cleVerrouDemande = (demandeId: string) => `apporteurs-demande:${demandeId}`;

/**
 * Pose les verrous advisory de transaction, TOUJOURS dans le même ordre : les SIREN (triés, sans doublon),
 * puis la demande. Même clé que les écrivains existants pour le SIREN (`apporteurs-siren:<siren>`).
 *
 * · avec au moins un SIREN : verrous SIREN ; `avecDemande` ajoute le verrou de la demande APRÈS eux ;
 * · sans SIREN : verrou `apporteurs-demande:<demandeId>` (il faut alors une demande) ;
 * · ni l'un ni l'autre : erreur franche, jamais un verrou sur rien.
 *
 * À appeler en TOUTE PREMIÈRE requête de la transaction. Le verrou SÉRIALISE les gestes ; il ne rafraîchit pas la vue : l'instantané Serializable est pris au début de la requête de verrou, donc avant l'attente, et la relance (40001) rattrape un instantané ancien.
 */
export async function verrouillerDemande(
  tx: DbVerrou,
  e: {
    siren?: string | readonly (string | null | undefined)[] | null;
    demandeId?: string | null;
    avecDemande?: boolean;
  },
): Promise<string[]> {
  const brut = Array.isArray(e.siren) ? e.siren : [e.siren as string | null | undefined];
  const sirens = [
    ...new Set(brut.map((s) => net(s)).filter((s): s is string => s !== null)),
  ].sort();
  const demandeId = net(e.demandeId);
  const cles: string[] = sirens.map(cleVerrouSiren);
  if (demandeId && (sirens.length === 0 || e.avecDemande)) cles.push(cleVerrouDemande(demandeId));
  if (cles.length === 0) throw new Error("verrouillerDemande : ni SIREN ni demande à verrouiller");
  for (const cle of cles) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cle}))`;
  return cles;
}

export type CauseUnicite = "option_occupee" | "cle_envoi";

/**
 * Quel index unique a refusé l'écriture ? `null` : ce n'est pas un P2002 que ce module sait lire (l'appelant
 * relance l'erreur). Lecture TOLÉRANTE de `meta.target` : nom d'index (texte), liste de colonnes, ou rien du tout
 * (alors le message est regardé). Un P2002 jamais relancé par la relance de sérialisation.
 */
export function causeUnicite(err: unknown): CauseUnicite | null {
  const e = err as {
    code?: unknown;
    message?: unknown;
    meta?: { target?: unknown; modelName?: unknown };
  } | null;
  if (!e || e.code !== "P2002") return null;
  const cible = e.meta?.target;
  const morceaux = (Array.isArray(cible) ? cible : [cible]).map((x) =>
    String(x ?? "").toLowerCase(),
  );
  const texte = `${morceaux.join(" ")} ${typeof e.message === "string" ? e.message.toLowerCase() : ""}`;
  if (texte.includes("cle_envoi") || texte.includes("cleenvoi")) return "cle_envoi";
  if (texte.includes("une_option_par_siret")) return "option_occupee";
  // Prisma ne connaît pas l'index partiel : il peut ne donner que la colonne. Un autre modèle qui a une colonne
  // `siret` unique n'est pas l'option : on exige le nom du modèle quand Prisma le donne.
  const modele = e.meta?.modelName;
  if (
    morceaux.length === 1 &&
    morceaux[0] === "siret" &&
    (modele === undefined || modele === null || modele === "TeamMemberDemande")
  )
    return "option_occupee";
  return null;
}

/**
 * Filtre `where` : la ligne n'est PAS du régime appel_v4. À répandre (`...HORS_REGIME_APPEL`) dans tout écrivain de
 * `repriseAt` qui ne gère pas l'option d'appel : sinon une reprise écrite sur une ligne en `option`/`essai` laisserait
 * l'index unique partiel garder la place pour toujours. Écrit en `OR` : `NOT regime = 'appel_v4'` exclurait aussi les
 * lignes sans régime (NULL).
 */
export const HORS_REGIME_APPEL: { AND: Prisma.TeamMemberDemandeWhereInput[] } = {
  AND: [{ OR: [{ regime: null }, { regime: { not: REGIME_APPEL_V4 } }] }],
};
