/**
 * Les questions de l'event-type, lues chez Calendly plutôt que recopiées.
 *
 * ## Pourquoi ce module ne contient AUCUN libellé
 *
 * Calendly apparie les réponses sur le **texte exact** de la question — casse et
 * accents compris. Recopier les libellés dans notre code créerait deux vérités
 * pour un seul fait, et la nôtre pourrirait au premier changement fait dans leur
 * interface. Le jour où Will reformule « Quel est votre besoin ? », notre
 * formulaire continuerait d'envoyer l'ancienne formulation, et Calendly
 * rangerait la réponse nulle part.
 *
 * Pire, et c'est le cas qui a motivé ce module : une question **ajoutée** chez
 * Calendly n'apparaîtrait jamais dans notre formulaire. Personne ne verrait
 * d'erreur — les rendez-vous continueraient d'arriver, simplement amputés d'une
 * réponse que Will croirait poser à tout le monde. Un silence de plus.
 *
 * ## 🔴 La règle qui gouverne tout le fichier
 *
 * **Une question qu'on ne sait pas rendre rend le formulaire INDISPONIBLE.**
 *
 * La tentation inverse — ignorer ce qu'on ne comprend pas et afficher le reste —
 * produit exactement la panne qu'on cherche à éviter : un formulaire qui a l'air
 * complet, une réservation qui aboutit, et une réponse obligatoire vide que
 * personne ne réclame. Mieux vaut renvoyer le visiteur sur la page Calendly, qui
 * saura poser la question, que de réserver à sa place en sautant un champ.
 *
 * C'est le même contrat que `availability.ts` : le repli n'est pas un cas
 * d'erreur, c'est le défaut.
 */

/** Les types de question que notre formulaire sait rendre. */
export const TYPES_RENDUS = ["string", "text", "phone_number", "single_select"] as const;

export type TypeQuestion = (typeof TYPES_RENDUS)[number];

export interface QuestionEventType {
  /** Le libellé EXACT, tel que Calendly le renverra dans `questions_and_answers`. */
  readonly libelle: string;
  readonly type: TypeQuestion;
  /** Position telle que Calendly la numérote — c'est elle qu'attend l'API. */
  readonly position: number;
  readonly requise: boolean;
  /** Choix proposés, pour `single_select` uniquement. */
  readonly choix: readonly string[];
  /** Le visiteur peut-il saisir une réponse libre en plus des choix ? */
  readonly autreAutorise: boolean;
  /**
   * Identifiant stable du champ dans le DOM.
   *
   * 🔑 Dérivé de la POSITION, pas du libellé. Un `name` d'input dérivé du texte
   * changerait à chaque reformulation, et une saisie en cours de route se
   * perdrait au redéploiement. La position, elle, est ce que l'API utilise déjà.
   */
  readonly champ: string;
}

/**
 * Ce que la lecture peut rendre.
 *
 * `incomplet` n'est pas une erreur technique : l'API a répondu, on a compris sa
 * réponse, et elle contient une question que nous ne savons pas poser. Le cas
 * mérite son propre nom parce que sa réponse est différente d'une panne — il
 * faut prévenir, pas réessayer.
 */
export type LectureQuestions =
  | { readonly ok: true; readonly questions: readonly QuestionEventType[] }
  | { readonly ok: false; readonly raison: "incomplet"; readonly typesInconnus: readonly string[] };

/** Préfixe des champs de question dans le formulaire. */
export const PREFIXE_CHAMP = "q";

/** Le nom du champ de formulaire pour une position donnée. */
export function champDeLaPosition(position: number): string {
  return `${PREFIXE_CHAMP}${position}`;
}

/**
 * Les questions que NOUS ne posons pas, même quand Calendly les propose.
 *
 * ## Pourquoi cette liste ne contredit pas la règle du fichier
 *
 * L'en-tête interdit de recopier des libellés parce qu'une recopie crée une
 * seconde vérité qui pourrit en silence. Ici, la recopie est le SUJET : Will a
 * demandé le 2026-09-02 que « Ville de l'entreprise » disparaisse du formulaire
 * — un champ de plus à remplir pour une information qu'on obtiendra en trois
 * secondes pendant l'appel, sur un écran dont la longueur perçue décide déjà
 * qui va au bout.
 *
 * Et surtout, le mode de rupture est le BON sens : si Will reformule la
 * question chez Calendly, le libellé ne correspond plus, et la question
 * REDEVIENT visible. Un champ qui réapparaît se voit ; un champ qui disparaît,
 * non. C'est exactement l'inverse du défaut que l'en-tête décrit.
 *
 * ## 🔴 UNE QUESTION REQUISE NE SE MASQUE JAMAIS
 *
 * Le masquage ne s'applique qu'aux questions FACULTATIVES. Masquer une question
 * obligatoire produirait la panne que tout ce module cherche à éviter : un
 * formulaire qui a l'air complet, une réservation qui aboutit, et une réponse
 * obligatoire vide que personne ne réclame. Si Will rend « Ville de
 * l'entreprise » obligatoire chez Calendly, elle revient — et c'est la bonne
 * réponse, parce que c'est lui qui l'aura décidé.
 *
 * La durabilité, elle, est ailleurs : la vraie suppression se fait dans le
 * tableau de bord Calendly (désactiver la question). Cette liste est le geste
 * qu'on peut poser depuis le code, pas la solution définitive.
 */
export const QUESTIONS_MASQUEES: readonly string[] = ["Ville de l'entreprise"];

/**
 * 2026-10-27 — la visio du Tour France IA (choix `tour`, type `tour_de_france_ia`)
 * DEMANDE la ville : c'est elle qui décide dans quelle ville l'entreprise compte
 * (« Ville de votre entreprise », obligatoire chez Calendly). Pour ce type, et pour
 * lui seul, rien n'est masqué : la réponse part avec le rendez-vous et se lit
 * ensuite comme les autres champs (`villeDuBrut`, fiche, console, synchro). Les
 * autres types gardent le masquage.
 */
export interface OptionsLecture {
  /** Vrai pour la visio du Tour : aucune question n'est masquée, la ville comprise. */
  readonly sansMasquage?: boolean;
}

/**
 * Compare deux libellés sans buter sur la casse, les accents ou la ponctuation.
 * Exportée pour le report (`report.ts`), qui apparie les réponses d'un ancien
 * rendez-vous aux questions ACTUELLES de l'event-type.
 */
export function normaliserLibelle(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Le libellé demande-t-il un site web (ou internet) ? */
export function estQuestionSiteWeb(libelle: string): boolean {
  return /\bsite ?(web|internet)\b/.test(normaliserLibelle(libelle));
}

const MOT_ENTREPRISE =
  "(?:(?:votre|l|la|le) )?(?:entreprise|societe|structure|organisation|organisme)";
const NOM_ENTREPRISE = new RegExp(
  `^(?:(?:nom|raison sociale) (?:(?:de|d) )?)?${MOT_ENTREPRISE}(?: (?:ou )?(?:(?:de|d) )?${MOT_ENTREPRISE})*(?: facultatif)?$`,
);

/**
 * La question demande-t-elle le NOM de l'entreprise (« Nom de l'entreprise », « Société »…) ?
 *
 * Volontairement stricte : le libellé entier doit correspondre, sinon non. Sur le
 * parcours public elle décide de NE PAS poser la question et d'y répondre par le
 * champ fixe « Entreprise ou organisation » : la ville, la taille, le secteur, le
 * site web ou une phrase qui cite « votre entreprise » ne doivent jamais passer.
 * La console garde sa règle large (`estQuestionEntreprise`), qui n'a pas ce risque.
 */
export function estQuestionNomEntreprise(libelle: string): boolean {
  return NOM_ENTREPRISE.test(normaliserLibelle(libelle));
}

/** La même question, en champ de saisie libre : la seule que le champ fixe peut remplacer. */
export function remplaceeParLeChampEntreprise(q: QuestionEventType): boolean {
  return (q.type === "string" || q.type === "text") && estQuestionNomEntreprise(q.libelle);
}

const MASQUEES_NORMALISEES = new Set(QUESTIONS_MASQUEES.map(normaliserLibelle));

/** Cette question active et FACULTATIVE est-elle de celles qu'on ne pose plus ? */
export function questionMasquee(
  libelle: string,
  requise: boolean,
  options: OptionsLecture = {},
): boolean {
  if (options.sansMasquage) return false;
  return !requise && MASQUEES_NORMALISEES.has(normaliserLibelle(libelle));
}

function estUnTypeRendu(v: unknown): v is TypeQuestion {
  return typeof v === "string" && (TYPES_RENDUS as readonly string[]).includes(v);
}

function texte(o: Record<string, unknown>, cle: string): string | null {
  const v = o[cle];
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

/**
 * Traduit les `custom_questions` d'un event-type en questions rendables.
 *
 * Pure et sans réseau : c'est ici que vivent toutes les décisions, donc c'est
 * ici qu'on peut les éprouver sans dépendre de Calendly.
 */
export function lireLesQuestions(
  customQuestions: unknown,
  options: OptionsLecture = {},
): LectureQuestions {
  if (!Array.isArray(customQuestions)) {
    // Un event-type sans question est parfaitement légitime — et l'absence de
    // la clé se lit comme « aucune », pas comme une panne.
    return { ok: true, questions: [] };
  }

  const questions: QuestionEventType[] = [];
  const typesInconnus: string[] = [];

  for (const brut of customQuestions) {
    if (typeof brut !== "object" || brut === null) {
      // Une entrée qu'on ne sait pas lire est une question qu'on ne posera pas.
      // La sauter en silence contredirait la règle du fichier.
      typesInconnus.push("entrée illisible dans custom_questions");
      continue;
    }
    const q = brut as Record<string, unknown>;

    // 🔑 Une question DÉSACTIVÉE ne doit pas être posée : Calendly jetterait la
    // réponse, et le visiteur aurait rempli un champ pour rien. Elle n'est pas
    // pour autant un type inconnu — on l'écarte sans fermer le formulaire.
    if (q["enabled"] === false) continue;

    const libelle = texte(q, "name");
    if (!libelle) {
      // 🔴 FERME, ne saute pas. Une question active sans libellé — en cours
      // d'édition chez Calendly, ou dont le champ a changé de nom — est
      // exactement le cas que la règle de ce fichier vise : le formulaire
      // s'afficherait complet, la réservation aboutirait, et une réponse
      // peut-être obligatoire manquerait sans que personne ne l'apprenne.
      //
      // Ce `continue` silencieux a survécu à la première version alors que le
      // fichier expliquait, en majuscules et vingt lignes plus haut, pourquoi
      // il ne fallait pas le faire.
      typesInconnus.push("question active sans libellé");
      continue;
    }

    const type = q["type"];
    if (!estUnTypeRendu(type)) {
      // ⚠️ ICI se joue la règle du fichier. Un `multi_select`, un téléversement
      // ou un type que Calendly ajoutera demain arrive dans cette branche, et
      // le formulaire entier devient indisponible. C'est voulu : afficher les
      // autres champs donnerait une réservation amputée qui a l'air complète.
      typesInconnus.push(typeof type === "string" ? type : String(type));
      continue;
    }

    const position = q["position"];
    if (typeof position !== "number" || !Number.isInteger(position) || position < 0) {
      // La position N'EST PAS décorative : c'est elle que l'API attend dans
      // `questions_and_answers`. Une position illisible rendrait la réponse
      // inappariable, donc la question est traitée comme non rendable.
      typesInconnus.push(`position illisible pour « ${libelle} »`);
      continue;
    }

    const choixBruts = q["answer_choices"];
    const choix = Array.isArray(choixBruts)
      ? choixBruts.filter((c): c is string => typeof c === "string" && c.trim() !== "")
      : [];

    // Un menu déroulant sans choix ne se rend pas : le visiteur verrait une
    // liste vide et ne pourrait pas répondre à une question peut-être requise.
    if (type === "single_select" && choix.length === 0) {
      typesInconnus.push(`liste vide pour « ${libelle} »`);
      continue;
    }

    // 🔑 Le masquage vient APRÈS tous les contrôles de rendabilité, et c'est
    // délibéré : une question masquée dont le TYPE est inconnu doit quand même
    // fermer le formulaire. Sinon, ajouter un libellé à `QUESTIONS_MASQUEES`
    // reviendrait à désarmer la règle du fichier pour cette question-là.
    if (questionMasquee(libelle, q["required"] === true, options)) continue;

    questions.push({
      libelle,
      type,
      position,
      requise: q["required"] === true,
      choix,
      autreAutorise: q["include_other"] === true,
      champ: champDeLaPosition(position),
    });
  }

  if (typesInconnus.length > 0) return { ok: false, raison: "incomplet", typesInconnus };

  // Trié sur la position, parce que c'est l'ordre que le visiteur voit chez
  // Calendly et qu'un ordre différent chez nous se remarquerait.
  questions.sort((a, b) => a.position - b.position);
  return { ok: true, questions };
}
