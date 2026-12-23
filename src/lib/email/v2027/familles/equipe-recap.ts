/**
 * Carte « La mission » de la famille « equipe » (lot E6, maquette 06) : ce que la proposition de mission faite à
 * un formateur salarié ou en CDD (`formateur-mission-proposee`, texte de base) dit déjà dans son corps, remis en
 * tête sous forme de carte.
 *
 * Module PUR. Il LIT la charge posée par l'émetteur (`server/qualiopi/trainers/mission-formateur.ts`), où les
 * dates et libellés sont DÉJÀ formatés. Il ne calcule, ne convertit et ne reformate RIEN : une valeur est reprise
 * caractère pour caractère, ou la ligne est omise. Une valeur n'est rendue que si c'est une chaîne lisible :
 * « undefined », « NaN » ou « null » ne peuvent pas atteindre le destinataire.
 *
 * ⛔ La carte ne dit JAMAIS ce que le corps ne dit pas dans la MÊME variante. Le corps de base dit : la formation,
 * les dates (du … au …), le rôle (« en tant que … »), la modalité, le lieu, l'effectif et la date limite de
 * réponse (« Sans réponse d'ici au … »), en 1er envoi comme en relance. Rien d'autre n'est repris : ni la durée
 * « sous 5 heures » (propre au corps), ni les informations pratiques, ni un honoraire.
 *
 * Pas de carte sur la variante chiffrée « honoraires » (`variante === "honoraires"`) : son corps est déjà la
 * liste des faits (formation, dates, lieu, honoraires, déplacement), et ses textes sont soumis à validation de
 * Will (`formateur-independant-textes.ts`, non édité ici). Pas de carte non plus sur les messages dont le corps
 * liste déjà tout (convocation J-7, rappel J-1, contresignature, fiche d'adaptation, entretien) : la répéter
 * serait du doublon. Les candidats n'ont pas de carte (sobriété).
 *
 * Le corps de la proposition est en français quelle que soit la langue du message : les libellés de la carte
 * le sont aussi.
 */

export interface LigneRecapEquipe {
  readonly cle: string;
  readonly valeur: string;
}

export interface RecapEquipe {
  readonly titre: string;
  readonly lignes: readonly LigneRecapEquipe[];
}

type Payload = Readonly<Record<string, unknown>>;

/** Chaîne exploitable : non vide, jamais un reste de calcul raté. */
export function valeurLisible(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  if (s === "") return null;
  if (/(^|[^\p{L}])(undefined|null|NaN|Infinity)([^\p{L}]|$)/u.test(s) || s.includes("[object")) {
    return null;
  }
  return s;
}

/** « du <début> au <fin> » comme le corps ; les deux dates reprises telles quelles, ou la seule qui existe. */
function plageDates(debut: unknown, fin: unknown): string | null {
  const d = valeurLisible(debut);
  const f = valeurLisible(fin);
  if (d !== null && f !== null) return d === f ? d : `du ${d} au ${f}`;
  return d ?? f;
}

export const TITRE_CARTE_MISSION = "La mission";

/**
 * La carte « La mission » d'un nom d'envoi, ou `null` s'il n'y a rien de sûr à montrer (le message reste alors
 * celui du gabarit, sans carte).
 */
export function recapEquipe(nom: string, payload: Payload): RecapEquipe | null {
  if (nom !== "formateur-mission-proposee") return null;
  // La variante chiffrée a sa propre liste de faits dans le corps : pas de doublon.
  if (payload["variante"] === "honoraires") return null;
  const p = payload;
  const entrees: readonly (readonly [string, string | null])[] = [
    ["Nature", valeurLisible(p["titreFormation"])],
    ["Rôle", valeurLisible(p["roleLibelle"])],
    ["Dates", plageDates(p["dateDebut"], p["dateFin"])],
    ["Modalité", valeurLisible(p["modalite"])],
    ["Lieu", valeurLisible(p["lieu"])],
    ["Public", valeurLisible(p["effectif"])],
    ["Réponse d'ici au", valeurLisible(p["dateLimiteReponse"])],
  ];
  const lignes: LigneRecapEquipe[] = [];
  for (const [cle, valeur] of entrees) if (valeur !== null) lignes.push({ cle, valeur });
  return lignes.length === 0 ? null : { titre: TITRE_CARTE_MISSION, lignes };
}

/** Familles de libellés de la pastille : un nom d'envoi du lot, ou `undefined` (le châssis garde son surtitre). */
const PASTILLE_EQUIPE: ReadonlySet<string> = new Set([
  "formateur-magic-link",
  "formateur-mission-proposee",
  "formateur-convocation-j7",
  "formateur-rappel-j1",
  "formateur-contresignature",
  "formateur-contrat-travail",
  "qualiopi-adaptation-formateur",
]);

const PASTILLE_CANDIDAT: ReadonlySet<string> = new Set(["candidature-recue", "vivier-information"]);

/**
 * Libellé de la pastille posée par la famille, ou `undefined` pour laisser le surtitre du gabarit (ou rien).
 *  - les 7 gabarits de l'équipe écrits à la main : « Équipe » (maquette 06) ;
 *  - l'accusé de candidature et l'information du vivier : « Votre candidature », comme la réponse au candidat
 *    (`candidature-reponse`) ; les deux autres messages aux candidats portent déjà leur surtitre ;
 *  - jamais sur les 53 textes des formateurs indépendants (soumis à validation de Will) ni sur la variante
 *    chiffrée de la proposition : on n'ajoute aucun mot à un texte non validé ;
 *  - jamais sur le préavis des visioconférences (destinataires : clients, pas l'équipe).
 */
export function libellePastilleEquipe(
  nom: string,
  payload: Payload,
  locale: "fr" | "en",
): string | undefined {
  if (nom === "formateur-mission-proposee" && payload["variante"] === "honoraires")
    return undefined;
  if (PASTILLE_EQUIPE.has(nom)) return "Équipe";
  if (PASTILLE_CANDIDAT.has(nom)) return locale === "en" ? "Your application" : "Votre candidature";
  return undefined;
}
