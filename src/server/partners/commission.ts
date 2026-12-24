/**
 * commission.ts — la résolution de commission, fonction PURE : le CALCUL est celui du moteur du
 * réseau d'apporteurs (`apporteurs-reseau/regles.ts`), les identifiants viennent de `pricing.ts`.
 *
 * 🔑 AUCUNE FORMULE ICI (forfait, taux, prorata, arrondi, exclusion) : une seconde formule finit
 * toujours par diverger de la première. Ce module RECONNAÎT la ligne (palier, sessions, récurrent)
 * puis interroge le moteur, sous CHAQUE grille de contrat : l'événement ne connaît pas l'apporteur,
 * donc pas son contrat. Un montant n'est annoncé que s'il est le même sous toutes les grilles ;
 * sinon la ligne part « à qualifier ».
 *
 * REQ-INT-006 : « calculé dans axionia par une fonction pure dérivée de pricing.ts ;
 * Partners ne contient aucune copie de la grille. » Ce module est le seul endroit où
 * la grille commerciale rencontre le contrat d'événements. Il n'en fait pas une copie :
 * il IMPORTE `COMMERCIAL_COMMISSIONS`, la SSOT du dépôt.
 *
 * 🔴 LE DÉFAUT QUE CE MODULE EXISTE POUR NE PAS REPRODUIRE (REQ-DM-015, A-2).
 * La formule antérieure était `flatEur × quantiteJournees × 100`. Elle DOUBLAIT la
 * commission sur tous les paliers pluri-journées, parce que le palier porte déjà la
 * durée : « Formation 2 jours » vaut 1 000 € dans la grille — c'est-à-dire 500 €
 * la journée, deux journées. Multiplier une seconde fois par 2 rend 2 000 €.
 * `jours` sert à IDENTIFIER LE PALIER, et à rien d'autre. Il ne multiplie aucune commission
 * dans ce fichier, et le test frontière le vérifie.
 *
 * 🔑 AUCUN CAS SANS BARÈME NE REND ZÉRO, AUCUN CAS NE LÈVE. REQ-DM-015 est explicite : « un cas
 * sans barème produit le blocage "barème indéfini", jamais 0 ni une exception ». Un
 * zéro se confond avec une commission nulle légitime ; une exception fait perdre
 * l'événement. Un verdict `bloquee` remonte en console et se traite à la main.
 * Le seul zéro possible est cette commission nulle légitime : une ligne reconnue mais offerte
 * (prix nul), ou d'un montant si faible que l'arrondi au centime donne zéro. Elle sort
 * `calculee` à zéro, comme dans le moteur.
 *
 * ── Écart avec le moteur sur une commande de plusieurs lignes ─────────────────────────────────
 * Le moteur arrondit UNE fois, sur le HT de la commande ; ici chaque ligne est arrondie. Pour des
 * lignes de même activité (et de même palier en formation), la somme transmise s'écarte du moteur
 * d'au plus un demi-centime par ligne, plus un demi-centime pour la commande. Ce n'est vrai en
 * formation que parce que `payloadDevisSigne` bloque les devis où une ligne calculée, sous son prix
 * public, côtoie une ligne de montant non nul elle-même « à qualifier » (même vendue à son prix
 * public), sans prix public ou au-dessus du sien : le moteur y compense l'une par l'autre, un calcul
 * ligne à ligne ne le peut pas. Un devis à ligne négative part, lui, en une seule ligne au total du
 * devis, « à qualifier », toutes activités (le contrat v3 refuse un HT de ligne négatif).
 * Paliers de formation DIFFÉRENTS dans un même devis : le moteur n'accepte qu'un palier par
 * commande, il n'y a donc pas de montant de référence unique. La somme transmise est celle du
 * moteur appliqué palier par palier, à la même borne d'arrondi près.
 *
 * ── Ce que l'événement ne sait pas : contrôles à faire côté Partners AVANT l'ouverture du canal ──
 * L'événement ne connaît pas l'apporteur ; un montant `calculee` n'est donc pas encore un dû.
 *  - Version du contrat signé : seules les grilles CONNUES du moteur sont comparées ici. Si la
 *    version signée est inconnue, le moteur ne calcule rien et alerte ; Partners doit faire pareil
 *    et ne pas retenir le montant reçu.
 *  - Même SIREN : le client du devis n'est pas l'entreprise de l'apporteur.
 *  - Protection : la commande est couverte par une déclaration de l'apporteur encore protégée.
 *  - Une seule commission par commande.
 *  - Avoirs : un avoir réduit ou annule la commission de la commande.
 */
import { createHash } from "node:crypto";

import {
  COMMERCIAL_COMMISSIONS,
  commissionFormation,
  type CommercialCommission,
} from "@/content/pricing";
import {
  baseHorsLignesRecurrentes,
  calculerCommissionSelonGrille,
  FORFAIT_CONFERENCE_CENTS,
  GRILLE_DE_LA_VERSION,
  JOURNEES_MIN_FORMATION_LONGUE,
  PALIERS_FORMATION,
  PALIERS_FORMATION_LONGUE,
  TIERS_RECURRENTS,
  type CalculCommission,
  type GrilleCommission,
} from "@/features/apporteurs-reseau/regles";

/** Les cinq valeurs de l'enum Prisma `ActiviteFacturation`. */
export type ActiviteFacturation = "formation" | "un_a_un" | "audit" | "implementation" | "site_web";

export type EntreeCommission = {
  /** Nullable : une ligne de devis peut ne porter aucune activité (`Devis.activite?`). */
  readonly activite: ActiviteFacturation | null;
  /** Formation : le nombre TOTAL de journées de la ligne (durée d'une session × sessions). */
  readonly jours: number | null;
  /**
   * Formation : le nombre de sessions identiques entre lesquelles `jours` se répartit (1 par
   * défaut). Trois sessions d'une journée ne sont pas une formation de trois jours : le moteur
   * leur applique deux règles différentes.
   */
  readonly sessions?: number;
  readonly montantHtCents: number;
  /**
   * Prix PUBLIC de référence de la ligne, en centimes HT (`prixReferenceDeLaLigne`). Formation :
   * il identifie, avec la durée, le palier du moteur. Absent, ou étranger à la grille du moteur :
   * aucun montant inventé, la ligne est bloquée « à qualifier ».
   */
  readonly prixReferenceHtCents?: number | null;
  /** La ligne du devis telle quelle : le moteur y reconnaît les prestations récurrentes. */
  readonly ligne?: unknown;
  /** Le devis est marqué Journée IA (`Devis.journeeIa`), comme au passage quotidien du moteur. */
  readonly journeeIa?: boolean;
};

export type ResolutionCommission = {
  readonly statut: "calculee" | "bloquee";
  /** L'id dans `COMMERCIAL_COMMISSIONS`, ou null si aucune entrée ne vise l'activité. */
  readonly commissionId: string | null;
  readonly montantCents: number | null;
  /** REQ-DM-015 / REQ-ARG-017 : le motif porté par la ligne bloquée. */
  readonly motifBlocage: "a_qualifier" | null;
  /**
   * Le libellé que l'apporteur lit. Écrit par REQ-ARG-017, pas inventé ici.
   *
   * 🔑 IL S'APPELAIT `libelleApporteur`, ET LA FRONTIÈRE L'A REFUSÉ (2026-09-05).
   * `FRONTIERE_INTERDITE` refuse toute clé qui contient « apporteur » — famille
   * `identite_autre_apporteur`, REQ-INT-029. La garde avait raison de rougir : elle
   * ne sait pas lire une intention, seulement un nom, et un nom qui dit « apporteur »
   * est indiscernable d'une fuite d'identité pour tout relecteur futur.
   *
   * La réponse n'a PAS été d'exempter le champ : une exemption de plus est une maille
   * de moins, et celle-ci aurait couvert par avance tous les `…Apporteur` qu'on
   * ajouterait ensuite. C'est le NOM qui était faux. La valeur n'a jamais été une
   * identité : c'est le libellé de la LIGNE DE GRILLE (« Formation 2 jours »,
   * « Prestation hors grille de commissions »). « Apporteur » n'y désignait que le
   * LECTEUR du libellé, pas son sujet.
   */
  readonly libelleCommission: string | null;
  /** La grille ET les règles QUI ONT SERVI, pour que Partners puisse épingler la version. */
  readonly grilleVersion: string;
};

const LIBELLE_BLOQUEE = "Prestation hors grille de commissions";

/**
 * L'empreinte des RÈGLES de calcul : le code du moteur, la reconnaissance de la ligne (ce fichier)
 * et les blocages de devis (`payloads.ts`), hors commentaires et mise en forme.
 *
 * 🔑 NE SE CHOISIT PAS : `version-des-regles.spec.ts` la recalcule depuis le code source et rougit
 * si elle diffère. La recopier est le seul moyen de reverdir, et la recopier change la version
 * transmise. Republier ensuite la grille : `pnpm exec tsx scripts/gates/grille-check.ts --publier`.
 */
export const EMPREINTE_REGLES = "04e015bb4768";

/**
 * La version de la grille et des règles, DÉRIVÉE de leur contenu.
 *
 * 🔑 Pourquoi pas un numéro à incrémenter : un numéro manuel est mis à jour par la
 * même personne, dans le même geste, que la grille qu'il est censé dater — il est
 * donc toujours juste au moment où on l'écrit et faux dès qu'on oublie. Une empreinte
 * du contenu ne s'oublie pas : elle change parce que la grille a changé, jamais parce
 * que quelqu'un y a pensé. Partners épingle cette valeur avec chaque commission :
 * deux commissions de versions différentes deviennent alors comparables.
 *
 * Seuls les champs qui ENTRENT DANS LE CALCUL sont hachés — un libellé retouché ne
 * doit pas invalider des commissions déjà versées. S'y ajoutent l'empreinte des règles et les
 * deux valeurs que le moteur lit dans `pricing.ts` hors de la grille (son code ne les montre pas).
 */
export function versionDeLaGrille(
  grille: ReadonlyArray<CommercialCommission>,
  regles: string = EMPREINTE_REGLES,
): string {
  const canonique = [
    ...grille.map((c) => `${c.id}|${c.kind}|${c.flatEur ?? ""}|${c.percent ?? ""}`).sort(),
    `regles|${regles}`,
    `recurrents|${[...TIERS_RECURRENTS].sort().join(",")}`,
    `conference|${FORFAIT_CONFERENCE_CENTS}`,
  ].join("\n");
  return createHash("sha256").update(canonique, "utf8").digest("hex").slice(0, 12);
}

/**
 * La version que porte chaque commission transmise : elle change dès que la grille OU les règles du
 * moteur changent. Partners suit le verdict de l'événement et ne recalcule rien depuis la grille
 * publiée.
 */
export const GRILLE_VERSION = versionDeLaGrille(COMMERCIAL_COMMISSIONS);

/**
 * L'id de commission qui vise une activité, et pour une formation le palier que
 * `jours` identifie.
 *
 * Formation : l'id RANGE la ligne dans une famille de la grille (`-4h` sous 1 jour, `-1j`
 * sous 2, `-2j` sous 3, `-3j` au-delà) ; le MONTANT vient du moteur et le LIBELLÉ des journées
 * réellement vendues (« Formation — 4 journées (500 € par journée) »), jamais la famille.
 */
function idPourActivite(activite: ActiviteFacturation, jours: number | null): string | null {
  switch (activite) {
    case "formation": {
      // Pas de journées = pas de palier. Aucun repli sur « 1 jour » : ce serait
      // inventer un palier, donc inventer un montant.
      // Contrat 2.3, A1.1 (2026-10-07) : par DEMI-journée au moins (0,5 = 4 heures).
      if (jours === null || !Number.isFinite(jours) || jours < 0.5 || (jours * 2) % 1 !== 0)
        return null;
      if (jours < 1) return "com-formation-4h";
      if (jours < 2) return "com-formation-1j";
      if (jours < 3) return "com-formation-2j";
      return "com-formation-3j";
    }
    case "un_a_un":
      return "com-un-a-un";
    case "audit":
      return "com-audit";
    case "implementation":
      return "com-integration";
    case "site_web":
      // La grille publiée ne porte AUCUNE entrée pour le site web, et le moteur ne le
      // commissionne que sous certains contrats : le verdict est un blocage, et le test
      // le prouve contre la grille réelle.
      return null;
  }
}

/** « Formation — 4 journées (500 € par journée) », « … — 1,5 journée … » : le libellé dit le compte. */
function libelleFormation(jours: number): string {
  const n = jours.toLocaleString("fr-FR");
  const mot = jours >= 2 ? "journées" : "journée";
  return `Formation — ${n} ${mot} (${commissionFormation(1)} € par journée)`;
}

/** Le verdict « à qualifier », sans montant. `commissionId` nomme l'entrée de grille si on la connaît. */
export function bloquee(commissionId: string | null): ResolutionCommission {
  return {
    statut: "bloquee",
    commissionId,
    montantCents: null,
    motifBlocage: "a_qualifier",
    libelleCommission: LIBELLE_BLOQUEE,
    grilleVersion: GRILLE_VERSION,
  };
}

/** Les grilles de contrat connues du moteur, dédoublonnées. */
const GRILLES: ReadonlyArray<GrilleCommission> = [...new Set(Object.values(GRILLE_DE_LA_VERSION))];

/** Le suffixe des paliers du moteur (`formation-generale-1j`), par durée d'UNE session. */
const SUFFIXE_PAR_DUREE: ReadonlyMap<number, string> = new Map([
  [0.5, "-4h"],
  [1, "-1j"],
  [2, "-2j"],
]);

/**
 * Le palier du moteur et sa quantité, reconnus par la durée d'une session ET le prix public de la
 * ligne. Deux familles au même prix (générale, métier) ont le même forfait : la première convient.
 * `null` si rien ne correspond exactement : un palier ne se devine pas.
 */
function palierDuMoteur(e: EntreeCommission): { palier: string; quantite: number } | null {
  const sessions = e.sessions ?? 1;
  const reference = e.prixReferenceHtCents ?? null;
  if (e.jours === null || reference === null) return null;
  // Au-delà de 99, le moteur ramène la quantité à 1 : il ne sait pas la compter.
  if (!Number.isInteger(sessions) || sessions < 1 || sessions > 99) return null;
  const duree = e.jours / sessions;
  if (duree >= JOURNEES_MIN_FORMATION_LONGUE) {
    // Formation longue : la quantité du moteur est le nombre de journées d'UNE formation.
    if (sessions !== 1) return null;
    const longue = PALIERS_FORMATION_LONGUE.find((p) => p.prixJourCents * duree === reference);
    return longue ? { palier: longue.id, quantite: duree } : null;
  }
  const suffixe = SUFFIXE_PAR_DUREE.get(duree);
  if (suffixe === undefined) return null;
  const court = PALIERS_FORMATION.find(
    (p) => p.id.endsWith(suffixe) && p.prixCents * sessions === reference,
  );
  return court ? { palier: court.id, quantite: sessions } : null;
}

/** Le montant du moteur s'il est le MÊME sous toutes les grilles de contrat, sinon `null`. */
function montantCommun(calcul: (grille: GrilleCommission) => CalculCommission): number | null {
  const montants = new Set(
    GRILLES.map((grille) => {
      const c = calcul(grille);
      return c.statut === "calculee" ? c.montantCents : null;
    }),
  );
  const [montant] = montants;
  return montants.size === 1 && montant !== undefined ? montant : null;
}

/**
 * Le verdict de commission d'une ligne : le montant du moteur, ou `bloquee` / `a_qualifier` quand
 * le moteur ne calcule rien seul, quand il ne doit rien (récurrent), ou quand le montant dépend du
 * contrat signé par l'apporteur (individuel, site web, formation longue, Journée IA).
 */
export function resoudreCommission(e: EntreeCommission): ResolutionCommission {
  if (e.activite === null) return bloquee(null);
  const activite = e.activite;

  // Journée IA : le moteur la traite à part, selon la grille signée (hors grille en v2), et la
  // grille publiée ne porte aucun identifiant pour elle. Jamais le taux de l'activité du devis.
  if (e.journeeIa === true) return bloquee(null);

  const id = idPourActivite(activite, e.jours);
  if (id === null) return bloquee(null);

  const entree = COMMERCIAL_COMMISSIONS.find((c) => c.id === id);
  if (entree === undefined) {
    // La grille a bougé sous ce module : l'id qu'il vise n'existe plus. C'est un
    // blocage, pas une exception — l'événement doit partir et l'anomalie se voir.
    return bloquee(null);
  }

  // Abonnement, maintenance, hébergement, licence : hors de la base commissionnable du moteur.
  const base = baseHorsLignesRecurrentes(e.montantHtCents, [e.ligne]);
  if (base < e.montantHtCents) return bloquee(id);

  const formation = activite === "formation" ? palierDuMoteur(e) : null;
  const montantCents = montantCommun((grille) =>
    calculerCommissionSelonGrille({
      grille,
      activite,
      factureHtCents: base,
      ...(formation ?? {}),
    }),
  );
  if (montantCents === null) return bloquee(id);

  return {
    statut: "calculee",
    commissionId: id,
    montantCents,
    motifBlocage: null,
    libelleCommission:
      activite === "formation" && e.jours !== null ? libelleFormation(e.jours) : entree.labelFr,
    grilleVersion: GRILLE_VERSION,
  };
}
