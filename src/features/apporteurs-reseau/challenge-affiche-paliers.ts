/**
 * Affiche et fiche d'un challenge À PLUSIEURS NIVEAUX : le modèle PUR (ni base, ni horloge).
 *
 * Deux temps : `lireFaitsAffiche` lit dans le règlement ce qui n'a pas de champ en base (conditions,
 * dates de versement) ; `modelePaliers` compose les textes. Règle : ce que le règlement ne dit pas,
 * ou dit autrement que prévu, ne s'affiche pas et n'est pas promis. La mise en forme est à part, dans
 * `supports/challenge-paliers/`.
 */
import {
  LIBELLE_PRODUIT,
  LIBELLE_PRODUIT_PLURIEL,
  attenteApresRapport,
  facturationEnLettres,
  jourEnLettres,
  lireConditionDePrix,
  montantEnLettres,
  reglementExclutLAutoAchat,
  type ProduitChallenge,
} from "./challenge-regles";

export interface FaitsReglement {
  apporteeSoiMeme: boolean;
  autoAchatExclu: boolean;
  contratALaCommande: boolean;
  piecesDuContrat: boolean;
  sansInscription: boolean;
  /** Le règlement se ferme à qui a refusé l'avenant, tant qu'il ne l'accepte pas. */
  avenantRefuse: boolean;
  /** Le règlement s'accepte dans l'espace avant le versement. */
  accordDemande: boolean;
  prixMinimumCents: number | null;
  /** Le règlement réserve le challenge à qui a fini « Premiers pas ». Absent sinon. */
  reservee?: true;
  /** Jours d'attente après le rapport, avant la vérification. */
  attenteJours: number | null;
  /** Dernier jour de versement ; null = illisible ou absent : aucune date n'est promise. */
  versement: {
    jour: string;
    /** Ancienne phrase : « ou N jours après la remise du dernier rapport ». */
    joursApresRapport: number | null;
    /** Contrat 2.13 : mois au-delà duquel la vérification repousse au 10 du mois suivant. */
    moisVerification: string | null;
  } | null;
}

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const aPlat = (t: string): string => t.replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

/**
 * La date limite de versement et, s'il y en a une, sa clause sur le dernier rapport : « ou N jours après
 * sa remise » (ancienne phrase) ou « ou, si sa vérification finit après le mois de…, au plus tard le 10 ».
 * Toute autre suite à la date, ou deux dates différentes : null (on ne coupe pas une réserve).
 * Seule la promesse « Chaque niveau atteint est versé… » compte : une date d'EXEMPLE n'en est pas une.
 */
function lireVersement(t: string): FaitsReglement["versement"] {
  const annonces = [...t.matchAll(/versée? au plus tard le /g)];
  const re = new RegExp(
    String.raw`chaque niveau atteint est versé au plus tard le (1er|\d{1,2}) (${MOIS.join("|")}) (\d{4})(?:\.|, ou (\d{1,3}) jours après la remise du dernier rapport nécessaire pour l'atteindre si cette date est plus tardive\.| ou, si la vérification du dernier rapport nécessaire finit après le mois (?:de |d')([a-zéû]+ \d{4}), au plus tard le 10 du mois qui suit la fin de cette vérification\.)`,
    "g",
  );
  const lus = [...t.matchAll(re)];
  if (lus.length === 0 || lus.length !== annonces.length) return null;
  const distincts = new Set(
    lus.map((m) => {
      const d = m[1] === "1er" ? 1 : Number(m[1]);
      const mois = MOIS.indexOf(m[2]!) + 1;
      return `${m[3]}-${String(mois).padStart(2, "0")}-${String(d).padStart(2, "0")}|${m[4] ?? ""}|${m[5] ?? ""}`;
    }),
  );
  if (distincts.size !== 1) return null;
  const [jour, jours, mois] = [...distincts][0]!.split("|") as [string, string, string];
  return { jour, joursApresRapport: jours ? Number(jours) : null, moisVerification: mois || null };
}

export function lireFaitsAffiche(reglement: string): FaitsReglement {
  const t = aPlat(reglement);
  const prix = lireConditionDePrix(reglement);
  return {
    apporteeSoiMeme: /que vous avez apportées vous-même/.test(t),
    autoAchatExclu: reglementExclutLAutoAchat(reglement),
    contratALaCommande: /contrat doit être en cours le jour où le client signe la commande/.test(t),
    piecesDuContrat: /pièces prévues par votre contrat/.test(t),
    sansInscription: /(sans|aucune) inscription/.test(t),
    avenantRefuse: /si vous avez refusé[^.]* l'avenant/.test(t),
    accordDemande: /vous acceptez ce règlement dans votre espace/.test(t),
    prixMinimumCents: prix.etat === "minimum" ? prix.cents : null,
    ...(/dont les \d+ jours de premiers pas sont terminés/.test(t)
      ? { reservee: true as const }
      : {}),
    attenteJours: attenteApresRapport(reglement),
    versement: lireVersement(t),
  };
}

/** La mention d'un challenge réservé : UNE source pour l'écran, la page à imprimer et le PDF. */
export const MENTION_RESERVE = "Réservé aux apporteurs qui ont fini Premiers pas.";

/** Un bout de phrase ; `gras` = mis en valeur. */
export type Segment = { texte: string; gras?: boolean };

export interface PaliersAffiche {
  periode: string;
  titre: string;
  niveaux: Array<{ depuis: string; montant: string; mention: string }>;
  total: string;
  exemple: string | null;
  titreConditions: string;
  conditions: Segment[][];
  calendrier: Array<{ quand: string; texte: string }>;
  note: string | null;
  libre: { titre: string; texte: string };
  cachet: string;
}

export interface ReglePaliers {
  titre: string;
  produit: ProduitChallenge;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  niveaux: ReadonlyArray<{ seuil: number; montantHtCents: number }>;
  faits?: FaitsReglement;
  /** Réservé à ceux qui ont fini « Premiers pas ». */
  reserve?: true;
}

/** « Mars 2031 : trois niveaux… » → « Trois niveaux… » : la période est écrite juste à côté. */
function titreCourt(titre: string): string {
  const court = titre.replace(
    new RegExp(String.raw`^\s*(${MOIS.join("|")}) \d{4}\s*:\s*`, "i"),
    "",
  );
  return court ? court.charAt(0).toUpperCase() + court.slice(1) : titre;
}

export function modelePaliers(regle: ReglePaliers): PaliersAffiche {
  const { faits, niveaux, produit, debutLe, finLe, paiementJusquAu } = regle;
  const un = LIBELLE_PRODUIT[produit];
  const plusieurs = LIBELLE_PRODUIT_PLURIEL[produit];
  // « Journée IA » → « Journées » pour l'exemple, comme le règlement.
  const unites = plusieurs.split(" ")[0]!;
  const montant = (cents: number) => `${montantEnLettres(cents)} HT en tout`;

  const dernier = niveaux.at(-1)!;
  const avant = niveaux.at(-2)!;
  const n = avant.seuil + 1;

  const conditions: Segment[][] = [];
  if (faits?.apporteeSoiMeme)
    conditions.push([
      { texte: "vous l'avez " },
      { texte: "apportée vous-même", gras: true },
      ...(faits.autoAchatExclu
        ? [{ texte: ", pour un autre client que vous ou votre entreprise" }]
        : []),
    ]);
  else if (faits?.autoAchatExclu)
    conditions.push([{ texte: "elle n'est pas commandée par vous ou votre entreprise" }]);
  if (faits?.contratALaCommande)
    conditions.push([
      { texte: "votre " },
      { texte: "contrat est en cours", gras: true },
      { texte: " le jour où le client signe la commande" },
    ]);
  conditions.push([
    { texte: "elle est " },
    { texte: `facturée ${facturationEnLettres(debutLe, finLe)}`, gras: true },
    { texte: " et " },
    { texte: "payée en entier", gras: true },
    ...(paiementJusquAu
      ? [{ texte: ` au plus tard le ${jourEnLettres(paiementJusquAu, true)}` }]
      : []),
  ]);
  if (faits?.prixMinimumCents != null)
    conditions.push([
      { texte: "son " },
      { texte: "prix net", gras: true },
      { texte: ", remises déduites, est d'au moins " },
      { texte: `${montantEnLettres(faits.prixMinimumCents)} HT`, gras: true },
    ]);

  const periode =
    debutLe.slice(0, 7) === finLe.slice(0, 7)
      ? `Du ${debutLe.endsWith("-01") ? "1er" : Number(debutLe.slice(8))} au ${jourEnLettres(finLe, true)}`
      : `Du ${jourEnLettres(debutLe, true)} au ${jourEnLettres(finLe, true)}`;
  const versement = faits?.versement ?? null;
  const calendrier: PaliersAffiche["calendrier"] = [
    { quand: periode, texte: `Les ${plusieurs} sont facturées.` },
  ];
  if (paiementJusquAu)
    calendrier.push({
      quand: `Au plus tard le ${jourEnLettres(paiementJusquAu, true)}`,
      texte: "Les clients les ont payées en entier.",
    });
  calendrier.push({
    quand:
      faits?.attenteJours != null ? `${faits.attenteJours} jours après chaque rapport` : "Ensuite",
    texte: "Une personne d'Axion-IA.com vérifie chaque condition.",
  });
  if (versement)
    calendrier.push({
      quand: `Au plus tard le ${jourEnLettres(versement.jour, true)}${versement.joursApresRapport || versement.moisVerification ? "*" : ""}`,
      texte: "La prime est versée, si toutes les conditions sont remplies.",
    });

  const notes: string[] = [];
  if (versement?.joursApresRapport)
    notes.push(
      `* Ou ${versement.joursApresRapport} jours après la remise du dernier rapport nécessaire pour atteindre le niveau, si cette date est plus tardive.`,
    );
  if (versement?.moisVerification)
    notes.push(
      `* Ou le 10 du mois qui suit la fin de la vérification du dernier rapport nécessaire, si elle finit après le mois ${/^[ao]/.test(versement.moisVerification) ? "d’" : "de "}${versement.moisVerification}.`,
    );
  if (faits?.accordDemande)
    notes.push("Vous acceptez le règlement dans votre espace avant le versement.");
  if (faits?.avenantRefuse)
    notes.push(
      "Si vous avez refusé, avant la publication du règlement, l'avenant qui prévoit ces primes, il faut d'abord l'accepter : la date limite est dans le règlement.",
    );
  if (faits?.piecesDuContrat) notes.push("Il faut aussi les pièces prévues par votre contrat.");

  const libre = {
    titre: faits?.sansInscription
      ? "Participation libre, sans inscription."
      : "En plus de vos commissions.",
    texte:
      "La prime s'ajoute à vos commissions. Ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.",
  };

  return {
    periode,
    titre: titreCourt(regle.titre),
    niveaux: niveaux.map((x) => ({
      depuis: `À partir de ${x.seuil} ${x.seuil === 1 ? un : plusieurs}`,
      montant: montantEnLettres(x.montantHtCents),
      mention: "HT en tout",
    })),
    total:
      "Les niveaux ne s'additionnent jamais : vous recevez le montant du plus haut niveau atteint, une seule fois.",
    exemple: n < dernier.seuil ? `Avec ${n} ${unites} : ${montant(avant.montantHtCents)}.` : null,
    titreConditions: `Une ${un} compte si…`,
    conditions,
    calendrier,
    note: notes.length ? notes.join(" ") : null,
    // Réservé : la mention prend le titre du cadre, ce qu'il disait passe au début de son texte.
    libre:
      regle.reserve || faits?.reservee
        ? { titre: MENTION_RESERVE, texte: `${libre.titre} ${libre.texte}` }
        : libre,
    cachet: "En plus de vos commissions",
  };
}
