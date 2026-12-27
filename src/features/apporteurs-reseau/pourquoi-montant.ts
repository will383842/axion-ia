/**
 * Réseau d'apporteurs — « Pourquoi ce montant ? » (lot DS-24, console ; même module pour la
 * version simple de l'espace, lot DS-7).
 *
 * LECTURE PURE du FIGÉ : le montant, le taux, la règle et la version du contrat ont été posés au
 * moment du passage et enregistrés sur la commission. Ce module les RECOPIE en phrases ; il ne
 * refait aucune opération sur un montant, n'appelle aucune fonction de la famille « calcul »
 * et n'accède à aucune base (les lignes lui sont données par `pourquoi-montant-lecture.ts`).
 * Seules constantes lues : `TAUX_BPS` et `PARRAINAGE_BPS` (le taux du contrat, pour le dire en
 * mots) et les libellés de palier.
 *
 * La prime de challenge est ABSENTE : la partie challenges reste éteinte (vague challenges).
 *
 * ⚠️ Atteignable par le worker : aucun `server-only`.
 */
import { PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { suspenduePourRejet } from "./encaissement-rejete";
import { libellePalierFormation, PARRAINAGE_BPS, PALIER_JOURNEE_IA, TAUX_BPS } from "./regles";

/** Ce que la lecture enregistrée rend pour UNE commission (colonnes déjà posées, rien de recalculé). */
export interface CommissionFigee {
  activite: string;
  palier: string | null;
  parrainage: boolean;
  statut: string;
  factureHtCents: number;
  prixPublicHtCents: number | null;
  montantCents: number | null;
  regleAppliquee: string | null;
  versionContrat: string | null;
  /** Numéro de la facture client (la commande). */
  numeroCommande: string | null;
  /** Paiement intégral du client (le plus tardif de la commande) ; `null` : pas encore, ou inconnu. */
  paiementIntegralLe: Date | null;
  motifNul: "animee_par_l_apporteur" | null;
  litigeDepuis: Date | null;
  litigeMotif: string | null;
  /** Dénomination de l'entreprise présentée (origine de la commission), si elle en vient. */
  origineDenomination: string | null;
  autofactureNumero: string | null;
  autofactureEmiseLe: Date | null;
  autofactureAttenteMotif: string | null;
  avoirNumero: string | null;
  verseeLe: Date | null;
  /** Quatre derniers chiffres du compte du virement déclaré. */
  virementIbanFin4: string | null;
}

export type EtatAutofacture = "emise" | "en_attente" | "pas_encore";

export interface PourquoiMontantConsole {
  commande: string | null;
  produit: string;
  prixHtCents: number;
  prixPublicHtCents: number | null;
  paiementIntegral: { regle: boolean; le: Date | null };
  regle: { code: string | null; libelle: string; versionContrat: string | null };
  /** Le taux du contrat, en mots (« 30 % ») ; `null` pour un forfait. */
  taux: string | null;
  montantCents: number | null;
  /** Pourquoi le montant est nul, absent ou écarté ; `null` quand le montant est simplement dû. */
  motif: string | null;
  /** Entreprise d'où vient la commission (« Hors entreprise » si aucune). */
  origine: string;
  autofacture: {
    numero: string | null;
    emiseLe: Date | null;
    etat: EtatAutofacture;
    attenteMotif: string | null;
  };
  avoirNumero: string | null;
  virement: { verseLe: Date; ibanFin4: string | null } | null;
}

/** Ce que l'espace a le droit de lire : AUCUN prix du client (ni facturé, ni public). */
export type CommissionFigeeEspace = Pick<
  CommissionFigee,
  | "activite"
  | "palier"
  | "parrainage"
  | "statut"
  | "montantCents"
  | "regleAppliquee"
  | "motifNul"
  | "litigeDepuis"
  | "paiementIntegralLe"
  | "verseeLe"
>;

/** Version simple (espace) : en mots, sans code, sans numéro, sans identifiant et sans prix du client. */
export interface PourquoiMontantEspace {
  produit: string;
  paiementIntegralLe: Date | null;
  regle: string;
  montantCents: number | null;
  motif: string | null;
  verseLe: Date | null;
}

const PRODUIT_PAR_ACTIVITE: Record<string, string> = {
  formation: "Formation",
  un_a_un: "Accompagnement 1-to-1",
  audit: "Audit",
  implementation: "Mise en service",
  site_web: "Site web",
  conference: "Conférence",
};

const CODE_PRIME = "prime_challenge";

function estPrime(c: Pick<CommissionFigee, "activite" | "regleAppliquee">): boolean {
  return c.activite === CODE_PRIME || c.regleAppliquee === CODE_PRIME;
}

function produitDe(c: Pick<CommissionFigee, "activite" | "palier" | "parrainage">): string {
  if (c.parrainage) return "Parrainage";
  if (c.palier === PALIER_JOURNEE_IA) return "Journée IA";
  return libellePalierFormation(c.palier) ?? PRODUIT_PAR_ACTIVITE[c.activite] ?? "Prestation";
}

/** « 30 % », « 12,5 % » : le taux du contrat, recopié de la table (pas déduit du montant). */
function tauxEnMots(bps: number | undefined): string | null {
  if (bps === undefined) return null;
  return `${String(bps / 100).replace(".", ",")} %`;
}

function tauxDe(c: Pick<CommissionFigee, "activite" | "regleAppliquee">): string | null {
  if (c.regleAppliquee === "parrainage_10") return tauxEnMots(PARRAINAGE_BPS);
  if (c.regleAppliquee !== "taux_ht" && c.regleAppliquee !== "plafond_base") return null;
  return tauxEnMots((TAUX_BPS as Record<string, number>)[c.activite]);
}

/**
 * Les mots de l'apporteur quand ceux de la console ne conviennent pas (ni « prorata » ni « palier »).
 * Choix assumé : le taux reste dit (il figure dans la grille de l'apporteur), le prix du client jamais.
 */
function libelleRegleEspace(
  c: Pick<CommissionFigee, "regleAppliquee">,
  taux: string | null,
  produit: string,
): string {
  switch (c.regleAppliquee) {
    case "forfait_palier":
      return `Forfait prévu pour : ${produit}, ajusté si le prix facturé est inférieur au prix prévu (art. 4.1 bis)`;
    case "prorata_remise":
      return "Forfait ajusté au prix facturé après remise (art. 4.1 bis)";
    case "plafond_base":
      return `${taux ? `${taux} du` : "Pourcentage du"} prix HT, hors abonnements et maintenance`;
    case "tarif_avant_date_effet":
      return "Montant prévu par votre contrat à la date de la commande";
    case "journee_ia":
      // Vrai pour une journée pleine, remisée ou multiple, sans lire le prix du client.
      return "Forfait par Journée IA, ajusté si le prix facturé est inférieur au prix prévu (art. 4.1 bis)";
    case "forfait_sessions":
      return "Forfait multiplié par le nombre de sessions, ajusté si le prix facturé est inférieur au prix prévu (art. 4.1 bis)";
    case "taux_ht":
    case "parrainage_10":
      return libelleRegle(c, taux, produit);
    default:
      return "Le détail de cette commission n'a pas été enregistré : le montant ci-dessus fait foi.";
  }
}

function libelleRegle(
  c: Pick<CommissionFigee, "regleAppliquee">,
  taux: string | null,
  produit: string,
): string {
  switch (c.regleAppliquee) {
    case "forfait_palier":
      return `Forfait du palier ${produit}`;
    case "prorata_remise":
      return "Forfait au prorata du prix facturé (art. 4.1 bis)";
    case "forfait_sessions":
      return "Forfait multiplié par le nombre de sessions";
    case "taux_ht":
      return taux ? `${taux} du prix HT` : "Pourcentage du prix HT";
    case "plafond_base":
      return `${taux ? `${taux} d'une` : "Pourcentage d'une"} base plafonnée au total HT hors récurrent`;
    case "parrainage_10":
      return "10 % de la commission du filleul (parrainage, art. 4.6)";
    case "tarif_avant_date_effet":
      return "Tarif du contrat en vigueur à la commande";
    case "journee_ia":
      return "Forfait Journée IA";
    default:
      return "Règle non enregistrée pour cette commission (antérieure à l'enregistrement des règles)";
  }
}

const MOTIF_STATUT_CONSOLE: Record<string, string> = {
  annulee:
    "Commission annulée avant facturation (commande annulée, prestation non réalisée, démentie ou fraude).",
  retenue:
    "Facturée puis retenue pour manquement ou fraude : neutralisée par un avoir (art. 4.5 bis).",
  reprise: "Reprise après un remboursement (art. 4.5).",
  a_qualifier: "À qualifier : le palier reste à préciser, le montant n'est pas encore arrêté.",
  en_attente_vigilance: "En attente des pièces de vigilance (seuil de 5 000 €, art. 5.4).",
};

const MOTIF_STATUT_ESPACE: Record<string, string> = {
  annulee: "Cette commission a été annulée avant facturation.",
  retenue: "Cette commission a été retenue : elle ne sera pas virée.",
  reprise: "Cette commission ne compte plus : le client a été remboursé.",
  a_qualifier: "Le montant n'est pas encore arrêté : la prestation reste à préciser.",
  en_attente_vigilance: "Le virement attend les pièces de vigilance de votre dossier.",
};

function motifDe(
  c: CommissionFigeeEspace & Partial<Pick<CommissionFigee, "litigeMotif">>,
  espace: boolean,
): string | null {
  if (c.motifNul === "animee_par_l_apporteur")
    return espace
      ? "Vous animez vous-même cette formation : aucune commission n'est due."
      : "L'apporteur anime lui-même la formation : aucune commission n'est due.";
  if (c.litigeDepuis && suspenduePourRejet(c))
    return espace
      ? "Le paiement du client n'a pas abouti : rien n'est facturé ni versé tant qu'il n'est pas reçu."
      : `Paiement du client rejeté : ni facturée ni versée (${c.litigeMotif}).`;
  if (c.litigeDepuis)
    return espace
      ? // La suspension peut être automatique (facture refaite) : ne rien dire du client.
        "Cette commission est suspendue : rien n'est versé pour le moment."
      : `Contestation écrite du client en cours : ni facturée ni versée${c.litigeMotif ? ` (${c.litigeMotif})` : ""}.`;
  const parStatut = (espace ? MOTIF_STATUT_ESPACE : MOTIF_STATUT_CONSOLE)[c.statut];
  if (parStatut) return parStatut;
  if (c.montantCents === 0)
    return espace
      ? "La règle appliquée ne prévoit pas de commission pour cette commande."
      : "Montant nul : la règle appliquée n'en prévoit pas pour cette commande.";
  return null;
}

function etatAutofacture(c: CommissionFigee): EtatAutofacture {
  if (c.autofactureNumero) return "emise";
  return c.autofactureAttenteMotif ? "en_attente" : "pas_encore";
}

/** Console : tout le figé, avec le code de règle et la version du contrat. `null` pour une prime. */
export function pourquoiMontantConsole(c: CommissionFigee): PourquoiMontantConsole | null {
  if (estPrime(c)) return null;
  const produit = produitDe(c);
  const taux = tauxDe(c);
  return {
    commande: c.numeroCommande,
    produit,
    prixHtCents: c.factureHtCents,
    prixPublicHtCents: c.prixPublicHtCents,
    paiementIntegral: { regle: c.paiementIntegralLe !== null, le: c.paiementIntegralLe },
    regle: {
      code: c.regleAppliquee,
      libelle: libelleRegle(c, taux, produit),
      versionContrat: c.versionContrat,
    },
    taux,
    montantCents: c.montantCents,
    motif: motifDe(c, false),
    origine: c.origineDenomination ?? "Hors entreprise",
    autofacture: {
      numero: c.autofactureNumero,
      emiseLe: c.autofactureEmiseLe,
      etat: etatAutofacture(c),
      attenteMotif: c.autofactureAttenteMotif,
    },
    avoirNumero: c.avoirNumero,
    virement: c.verseeLe ? { verseLe: c.verseeLe, ibanFin4: c.virementIbanFin4 } : null,
  };
}

/** Espace (version simple, lot DS-7) : en mots, jamais de code, de numéro, de compte ni de version. */
export function pourquoiMontantEspace(c: CommissionFigeeEspace): PourquoiMontantEspace | null {
  if (estPrime(c)) return null;
  // Un complément hérite de la règle d'origine, qui n'explique pas son montant.
  const complement = !!c.palier?.startsWith(PREFIXE_PALIER_COMPLEMENT);
  const produit = complement ? "Complément de commission" : produitDe(c);
  return {
    produit,
    paiementIntegralLe: c.paiementIntegralLe,
    regle: complement
      ? "Complément : le client a de nouveau payé sa commande."
      : libelleRegleEspace(c, tauxDe(c), produit),
    montantCents: c.montantCents,
    motif: motifDe(c, true),
    verseLe: c.verseeLe,
  };
}
