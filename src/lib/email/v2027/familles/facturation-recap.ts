/**
 * Récapitulatif de la famille « facturation » (lot E4) : numéro, date, montant « tel qu'au document ».
 *
 * Module PUR. Il LIT la charge déjà envoyée par l'émetteur ; les valeurs y sont déjà formatées (« 2 940,00 € TTC »,
 * « 11/08/2026 »). Il ne calcule, n'arrondit, ne convertit et ne reformate RIEN : une valeur est reprise caractère
 * pour caractère, ou la ligne est omise. Aucun montant n'est écrit en dur ici.
 *
 * Une ligne n'est rendue que si la charge porte une CHAÎNE non vide : un nombre brut (jours de retard, pourcentage)
 * n'est jamais repris, et « undefined », « null » ou « NaN » ne peuvent pas atteindre le destinataire.
 */

export interface LigneRecapFacturation {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapFacturation {
  readonly titre: string;
  readonly lignes: readonly LigneRecapFacturation[];
}

type Locale = "fr" | "en";

/** Chaîne exploitable : non vide, jamais un reste de calcul raté (« undefined », « NaN »...). */
export function valeurLisible(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s === "") return null;
  if (/(^|[^\p{L}])(undefined|null|NaN|Infinity)([^\p{L}]|$)/u.test(s) || s.includes("[object"))
    return null;
  return s;
}

/**
 * Libellé d'une pièce signée, nettoyé comme dans le gabarit (`designationPiece`) : une précision entre
 * parenthèses est une note interne, et « la pièce » (libellé par défaut) n'apprend rien au client.
 */
function libellePieceClient(v: unknown): string | null {
  const s = (valeurLisible(v) ?? "")
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/^(la|le|l'|les|un|une)\s+/i, "")
    .trim();
  return s === "" || /^(pièce|piece|document)$/i.test(s) ? null : s;
}

const L = {
  fr: {
    numero: "Numéro",
    date: "Date",
    dateEnvoi: "Envoyé le",
    montant: "Montant",
    montantHt: "Montant HT",
    montantTva: "TVA",
    montantTtc: "Montant TTC",
    resteDu: "Reste dû",
    soldeDu: "Solde restant dû",
    echeance: "Échéance",
    validite: "Valable jusqu'au",
    regleLe: "Réglée le",
    payeLe: "Payé le",
    lienValable: "Lien valable jusqu'à",
    formation: "Formation",
    piece: "Document",
    periode: "Période",
    mission: "Mission",
    contestation: "Contestation possible jusqu'au",
    opco: "OPCO",
    session: "Session",
    debut: "Début de la session",
    depot: "Dépôt avant le",
    formule: "Formule retenue",
    tFacture: "Votre facture",
    tAvoir: "Votre avoir",
    tDevis: "Votre devis",
    tCommande: "Votre commande",
    tDocument: "Votre document",
    tAutofacture: "Votre autofacture",
    tOpco: "Votre dossier de financement",
    tPaiement: "Votre paiement",
  },
  en: {
    numero: "Number",
    date: "Date",
    dateEnvoi: "Sent on",
    montant: "Amount",
    montantHt: "Amount excl. VAT",
    montantTva: "VAT",
    montantTtc: "Amount incl. VAT",
    resteDu: "Amount due",
    soldeDu: "Remaining balance",
    echeance: "Due date",
    validite: "Valid until",
    regleLe: "Paid on",
    payeLe: "Paid on",
    lienValable: "Link valid until",
    formation: "Training",
    piece: "Document",
    periode: "Period",
    mission: "Mission",
    contestation: "Dispute possible until",
    opco: "OPCO",
    session: "Session",
    debut: "Session start",
    depot: "File by",
    formule: "Selected option",
    tFacture: "Your invoice",
    tAvoir: "Your credit note",
    tDevis: "Your quote",
    tCommande: "Your order",
    tDocument: "Your document",
    tAutofacture: "Your self-billing invoice",
    tOpco: "Your funding file",
    tPaiement: "Your payment",
  },
} as const;

type Payload = Readonly<Record<string, unknown>>;
type Entree = readonly [cle: string, valeur: unknown];

function construire(titre: string, entrees: readonly Entree[]): RecapFacturation | null {
  const lignes: LigneRecapFacturation[] = [];
  for (const [cle, brut] of entrees) {
    const valeur = valeurLisible(brut);
    if (valeur !== null) lignes.push({ cle, valeur });
  }
  return lignes.length === 0 ? null : { titre, lignes };
}

/** Variante d'un suivi OPCO sans montant : les deux relances et l'envoi portent la même identité de dossier. */
function suiviOpco(p: Payload, t: (typeof L)[Locale]): RecapFacturation | null {
  return construire(t.tOpco, [
    [t.formation, p["intituleFormation"]],
    [t.session, p["numeroSession"]],
    [t.debut, p["dateDebutSession"]],
    [t.opco, p["nomOpco"]],
    [t.depot, p["dateLimiteDepot"]],
  ]);
}

/**
 * Récapitulatif d'un nom d'envoi de la famille, ou `null` s'il n'y a rien de sûr à montrer (le message reste alors
 * celui du gabarit, sans bloc). Le code de signature (`devis-code-signature`) n'a jamais de récapitulatif.
 */
export function recapFacturation(
  nom: string,
  payload: Payload,
  locale: Locale,
): RecapFacturation | null {
  const t = L[locale];
  const p = payload;
  // Gabarits en sommeil (financement par un tiers) : reconnus par motif, jamais cités par nom.
  if (/^facture-pieces-remboursement-/.test(nom)) {
    return construire(t.tFacture, [
      [t.numero, p["numero"]],
      [t.montant, p["montantLabel"]],
      [t.regleLe, p["payeeLe"]],
      [t.opco, p["opcoNom"]],
    ]);
  }
  if (/^opco-suivi-/.test(nom)) return suiviOpco(p, t);
  switch (nom) {
    case "facture-envoi": {
      const avoir = p["estAvoir"] === true;
      return construire(avoir ? t.tAvoir : t.tFacture, [
        [t.numero, p["numero"]],
        [t.montant, p["montantLabel"]],
        // Le gabarit n'annonce aucune échéance sur un avoir : le récapitulatif non plus.
        ...(avoir ? [] : ([[t.echeance, p["dateEcheanceLabel"]]] as const)),
      ]);
    }
    case "qualiopi-relance-impayee": {
      const solde = p["soldePartiel"] === true;
      return construire(t.tFacture, [
        [t.numero, p["numeroFacture"]],
        // `montantDu` est le reste dû NET, déjà formaté par l'émetteur : jamais le total de la facture.
        [solde ? t.soldeDu : t.resteDu, p["montantDu"]],
        [t.echeance, p["dateEcheance"]],
      ]);
    }
    case "devis-envoi":
      return construire(t.tDevis, [
        [t.numero, p["numero"]],
        [t.montant, p["montantLabel"]],
        [t.validite, p["dateValiditeLabel"]],
      ]);
    case "devis-commande-confirmation":
      return construire(t.tCommande, [
        [t.numero, p["numero"]],
        [t.formule, p["formuleRetenue"]],
        [t.montantHt, p["montantHtLabel"]],
        [t.montantTva, p["montantTvaLabel"]],
        [t.montantTtc, p["montantTtcLabel"]],
      ]);
    case "relance-devis-client":
      return construire(t.tDevis, [
        [t.numero, p["numero"]],
        [t.dateEnvoi, p["dateEnvoi"]],
      ]);
    case "convention-envoi":
      // La référence est déjà écrite dans le corps du gabarit : une seule fois dans l'e-mail.
      return construire(t.tDocument, [[t.formation, p["titreFormation"]]]);
    case "piece-exemplaire-signe":
      return construire(t.tDocument, [
        // Même choix que le gabarit : le numéro de devis, celui que le client connaît, sinon celui de la pièce.
        [t.numero, valeurLisible(p["numeroDevis"]) ?? p["numero"]],
        // Le libellé de la pièce n'existe qu'en français : l'anglais ne le montre pas, comme le gabarit.
        ...(locale === "fr" ? ([[t.piece, libellePieceClient(p["libellePiece"])]] as const) : []),
      ]);
    case "autofacture-transmission":
      return construire(t.tAutofacture, [
        [t.numero, p["numero"]],
        [t.periode, p["periodeLabel"]],
        [t.mission, p["missionLabel"]],
        [t.montant, p["montantLabel"]],
        [t.echeance, p["dateEcheanceLabel"]],
        [t.contestation, p["contestationAvantLabel"]],
      ]);
    // Les trois gabarits `payment-*` sont dormants : la garde `aucun-gabarit-orphelin` interdit de les
    // nommer dans du code de production, ils n'ont donc pas de récapitulatif (la note de sécurité suffit).
    default:
      return null;
  }
}

/** Phrase de sécurité de la maquette 04 (mot pour mot en français). */
export const NOTE_SECURITE_FACTURATION = {
  fr: "Pour votre sécurité, Axion-IA.com ne vous demande jamais votre mot de passe ni vos coordonnées bancaires par e-mail.",
  en: "For your security, Axion-IA.com never asks for your password or your bank details by email.",
} as const;

/** Clé de la ligne mise en grand : le montant (à payer, à signer ou versé). Sans montant, aucune vedette. */
export function vedetteFacturation(recap: RecapFacturation, locale: Locale): string | undefined {
  const t = L[locale];
  const montants: readonly string[] = [t.montantTtc, t.resteDu, t.soldeDu, t.montant];
  return recap.lignes.find((l) => montants.includes(l.cle))?.cle;
}
