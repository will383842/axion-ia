/**
 * Récapitulatif de la famille « formation » (lot E3) : le bloc « Informations pratiques » de la maquette 03
 * (dates, modalité, lieu, session) et le bloc du lien de présence (séance, durée de validité).
 *
 * Module PUR. Il LIT la charge déjà envoyée par l'émetteur ; les dates et libellés y sont DÉJÀ formatés. Il ne
 * calcule, ne convertit et ne reformate RIEN : une valeur est reprise caractère pour caractère, ou la ligne est
 * omise. Les « Horaires » et le « Formateur » de la maquette ne sont dans aucune charge : ils ne sont pas montrés
 * (on n'invente rien). Une ligne n'est rendue que si la charge porte une CHAÎNE lisible : « undefined », « NaN »
 * ou « Voir convocation » ne peuvent pas atteindre le destinataire.
 *
 * La durée de validité du lien de présence est lue dans sa constante (`HEURES_VALIDITE_LIEN`), jamais recopiée.
 * Les 90 jours du lien du portail et les 14 jours des documents n'ont, dans le code, aucune constante partageable
 * (littéraux du gabarit ou du serveur) : ils ne sont pas répétés ici, le corps du gabarit les dit déjà.
 */
import { HEURES_VALIDITE_LIEN } from "../../templates/qualiopi-emargement-lien";

export interface LigneRecapFormation {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapFormation {
  readonly titre: string;
  readonly lignes: readonly LigneRecapFormation[];
}

type Payload = Readonly<Record<string, unknown>>;
type Entree = readonly [cle: string, valeur: unknown];

/** Chaîne exploitable : non vide, jamais un reste de calcul raté, jamais le « Voir convocation » des anciens jobs. */
export function valeurLisible(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s === "" || s.toLowerCase() === "voir convocation") return null;
  if (/(^|[^\p{L}])(undefined|null|NaN|Infinity)([^\p{L}]|$)/u.test(s) || s.includes("[object"))
    return null;
  return s;
}

const L = {
  fr: {
    infos: "Informations pratiques",
    lienPresence: "Votre lien de présence",
    formation: "Formation",
    dates: "Dates",
    debut: "Début",
    modalite: "Modalité",
    lieu: "Lieu",
    outil: "Outil de visio",
    session: "Session",
    seance: "À signer",
    validite: "Valable",
    jusquApres: (h: number) => `${h} heures après la fin de la session`,
    au: "au",
  },
  en: {
    infos: "Practical information",
    lienPresence: "Your attendance link",
    formation: "Training",
    dates: "Dates",
    debut: "Start",
    modalite: "Format",
    lieu: "Venue",
    outil: "Video tool",
    session: "Session",
    seance: "To sign",
    validite: "Valid",
    jusquApres: (h: number) => `${h} hours after the end of the session`,
    au: "to",
  },
} as const;

function construire(titre: string, entrees: readonly Entree[]): RecapFormation | null {
  const lignes: LigneRecapFormation[] = [];
  for (const [cle, brut] of entrees) {
    const valeur = valeurLisible(brut);
    if (valeur !== null) lignes.push({ cle, valeur });
  }
  return lignes.length === 0 ? null : { titre, lignes };
}

/** « <début> au <fin> » : les deux dates reprises telles quelles, ou la seule qui existe. */
function plageDates(debut: unknown, fin: unknown, mot: string): string | null {
  const d = valeurLisible(debut);
  const f = valeurLisible(fin);
  if (d !== null && f !== null) return d === f ? d : `${d} ${mot} ${f}`;
  return d ?? f;
}

/**
 * Récapitulatif d'un nom d'envoi de la famille, ou `null` s'il n'y a rien de sûr à montrer (le message reste
 * alors celui du gabarit, sans bloc). Seuls les messages qui portent des informations pratiques ont un bloc.
 */
export function recapFormation(
  nom: string,
  payload: Payload,
  locale: "fr" | "en",
): RecapFormation | null {
  const t = L[locale];
  const p = payload;
  switch (nom) {
    case "qualiopi-convocation":
    case "qualiopi-rappel-j7":
    case "qualiopi-rappel-j1":
      return construire(t.infos, [
        [t.formation, p["titreFormation"]],
        [t.dates, plageDates(p["dateDebut"], p["dateFin"], t.au)],
        [t.modalite, p["modalite"]],
        [t.lieu, p["lieu"]],
        [t.outil, p["outilVisio"]],
        [t.session, p["numeroSession"]],
      ]);
    case "qualiopi-emargement-lien":
      return construire(t.lienPresence, [
        [t.formation, p["titreFormation"]],
        [t.debut, p["dateDebutFormation"]],
        [t.seance, p["demiJourneeLibelle"]],
        // Le gabarit ne cite les 48 h que sans demi-journée : avec elle, le lien se ferme à la fin du créneau.
        [
          t.validite,
          valeurLisible(p["demiJourneeLibelle"]) ? "" : t.jusquApres(HEURES_VALIDITE_LIEN),
        ],
        [t.session, p["numeroSession"]],
      ]);
    default:
      return null;
  }
}

/** Clé de la ligne mise en grand : les dates de la formation, à défaut son début. */
export function vedetteFormation(recap: RecapFormation, locale: "fr" | "en"): string | undefined {
  const t = L[locale];
  const dates: readonly string[] = [t.dates, t.debut];
  return recap.lignes.find((l) => dates.includes(l.cle))?.cle;
}
