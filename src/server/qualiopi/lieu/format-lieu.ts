/**
 * Qualiopi — Formatage du lieu de déroulement d'une prestation.
 *
 * Fonctions PURES (aucun I/O), partagées par la fiche session, le calendrier et
 * les documents légaux (convention L.6353-1, convocation — Qualiopi off.9 :
 * information du bénéficiaire sur les conditions de déroulement).
 *
 * Miroir exact des champs `lieu*` de `TrainingSession` et `CoachingSession`.
 * Tous nullables : une prestation legacy sans lieu renvoie `null` (les documents
 * retombent alors sur la modalité seule — comportement inchangé).
 */

/** Valeurs de l'enum Prisma `LieuType` (miroir, sans import du client). */
export type LieuTypeValue = "sur_site" | "nos_locaux" | "distanciel";

/** Champs `lieu*` d'une session (formation collective ou coaching 1-to-1). */
export interface LieuFields {
  lieuType?: LieuTypeValue | null;
  lieuIntitule?: string | null;
  lieuAdresse?: string | null;
  lieuCodePostal?: string | null;
  lieuVille?: string | null;
  lieuSalle?: string | null;
  lieuVisioUrl?: string | null;
  /**
   * Accès pour le formateur (2026-09-03). Portés par `LieuFields` parce qu'ils
   * se SAISISSENT avec le lieu ; volontairement ignorés par `formatLieu` et
   * `isLieuRenseigne` : un nom et un téléphone d'accueil n'ont rien à faire sur
   * une convention ni une convocation stagiaire.
   */
  contactSurPlaceNom?: string | null;
  contactSurPlaceTelephone?: string | null;
  consignesAcces?: string | null;
}

const LABELS: Record<LieuTypeValue, string> = {
  sur_site: "Sur site",
  nos_locaux: "Nos locaux",
  distanciel: "Distanciel",
};

/** Chaîne non vide après trim, sinon null. */
function clean(v: string | null | undefined): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
}

/** Hôte lisible d'une URL de visio (ex. `meet.google.com`). Null si URL invalide. */
function visioHost(url: string | null | undefined): string | null {
  const u = clean(url);
  if (u === null) return null;
  try {
    return new URL(u).hostname || null;
  } catch {
    return null;
  }
}

/**
 * Le lien de visioconférence tel qu'on le REMET à un participant — entier,
 * cliquable. `null` s'il n'y a rien d'utilisable.
 *
 * 🔴 ADR 0048 §4.1 (2026-09-05). C'est la fonction JUMELLE de `formatLieu`, et
 * leur opposition EST la décision : `formatLieu` réduit délibérément l'URL à son
 * hôte parce qu'il sert des pièces ARCHIVÉES (convention, convocation), souvent
 * réexpédiées et versées au dossier de contrôle — un lien qui vaut clé d'accès
 * n'y a pas sa place. Cette réduction reste, elle est juste.
 *
 * Le défaut n'était pas la réduction : c'est qu'elle s'appliquait au SEUL canal
 * qui devait faire exception. Résultat mesuré avant ce correctif — le stagiaire
 * d'une session à distance recevait la chaîne « meet.google.com » et n'avait
 * aucune manière d'entrer.
 *
 * 🔑 Les deux fonctions partagent `visioHost`, et ce n'est pas une économie :
 * c'est l'invariant. Une session dont la convocation affiche « meet.google.com »
 * doit TOUJOURS avoir un lien remettable, et réciproquement. Deux prédicats
 * séparés divergeraient au premier changement — le motif que ce dépôt paie sans
 * arrêt.
 */
export function lienVisioRemis(l: LieuFields): string | null {
  const u = clean(l.lieuVisioUrl);
  if (u === null) return null;
  // `visioHost` rend `null` sur une chaîne qui n'est pas une URL absolue (« à
  // venir », « lien Teams à suivre », un hôte sans schéma). Une telle valeur
  // n'est PAS un lien de connexion : la remettre ferait cliquer dans le vide.
  return visioHost(u) !== null ? u : null;
}

/** Vrai dès qu'au moins un champ de lieu est renseigné (pilote le score de complétude). */
export function isLieuRenseigne(l: LieuFields): boolean {
  return (
    l.lieuType != null ||
    clean(l.lieuIntitule) !== null ||
    clean(l.lieuAdresse) !== null ||
    clean(l.lieuCodePostal) !== null ||
    clean(l.lieuVille) !== null ||
    clean(l.lieuSalle) !== null ||
    clean(l.lieuVisioUrl) !== null
  );
}

/**
 * Rend le lieu en une ligne lisible. `null` si rien n'est renseigné.
 *
 * Exemples :
 *   « Sur site — 11 Av. Paul Verlaine, 38100 Grenoble · Salle B2 »
 *   « Nos locaux »
 *   « Distanciel — meet.google.com »
 *   « Sur site — 48 bd des Belges, 69006 Lyon · Salle Curie · visio meet.google.com »
 *
 * 🔴 Le dernier cas est celui d'une session HYBRIDE (recette 2026-09-03). Le
 * lien de visio n'était rendu QUE pour `lieuType === "distanciel"` : une
 * session tenue en salle et retransmise annonçait une salle et rien d'autre,
 * et les participants à distance n'avaient aucune manière d'entrer. On l'ajoute
 * donc dès qu'il est renseigné — par son HÔTE seul, jamais le lien complet, qui
 * vaut souvent clé d'accès.
 */
export function formatLieu(l: LieuFields): string | null {
  if (!isLieuRenseigne(l)) return null;

  if (l.lieuType === "distanciel") {
    const host = visioHost(l.lieuVisioUrl);
    return host !== null ? `${LABELS.distanciel} — ${host}` : LABELS.distanciel;
  }

  const codePostalVille = [clean(l.lieuCodePostal), clean(l.lieuVille)].filter(Boolean).join(" ");
  const adresse = [clean(l.lieuAdresse), codePostalVille.length > 0 ? codePostalVille : null]
    .filter(Boolean)
    .join(", ");

  const base = [
    l.lieuType != null ? LABELS[l.lieuType] : null,
    clean(l.lieuIntitule),
    adresse.length > 0 ? adresse : null,
  ]
    .filter(Boolean)
    .join(" — ");

  const nomSalle = clean(l.lieuSalle);
  // « Salle de réunion » porte déjà le mot : ne pas écrire « Salle Salle de réunion ».
  const salle =
    nomSalle === null || /^salle(?![\p{L}\p{N}])/iu.test(nomSalle) ? nomSalle : `Salle ${nomSalle}`;
  const avecSalle = salle !== null ? (base.length > 0 ? `${base} · ${salle}` : salle) : base;

  // Hybride : la salle ET le lien. `visioHost` rend `null` sur une URL illisible,
  // ce qui laisse la ligne inchangée plutôt que d'y coller une chaîne douteuse.
  const hostMixte = visioHost(l.lieuVisioUrl);
  const rendu =
    hostMixte !== null && avecSalle.length > 0 ? `${avecSalle} · visio ${hostMixte}` : avecSalle;

  if (rendu.length === 0) {
    // Ni type, ni intitulé, ni adresse, ni salle : reste l'URL de visio éventuelle.
    const host = visioHost(l.lieuVisioUrl);
    return host !== null ? `${LABELS.distanciel} — ${host}` : null;
  }
  return rendu;
}
