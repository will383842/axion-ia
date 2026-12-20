/**
 * État d'une demande reçue depuis une page de personne : il se CALCULE à partir de dates
 * déjà en base, il ne se stocke pas. Module pur (ni base, ni horloge : `maintenant` est donné).
 *
 * Garde-fou : la seule durée calculée est celle d'Axion-IA.com (`minutesOuvreesTourAxion`).
 * Le clic de la personne est un fait (`rappelPersonneAt`), jamais l'opérande d'un calcul.
 */
import { ALERTE_NON_RECONTACTE_MINUTES_OUVREES } from "@/lib/equipe/fenetre-rappel";
import { minutesOuvreesEntre as minutesOuvreesEntreSur } from "@/lib/heures-ouvrees";
import { calendrierDemandes } from "@/lib/equipe/jours-ouvres-demandes";

/** Minutes ouvrées selon le calendrier des demandes, le même que celui de l'heure annoncée. */
function minutesOuvreesEntre(a: Date, b: Date): number {
  return minutesOuvreesEntreSur(a, b, calendrierDemandes);
}

export type MotifReprise =
  | "echeance"
  | "will"
  | "sans_fenetre"
  | "email_non_remis"
  // Régime garde (lot L3) : heure limite passée sans clic, absence annoncée, fausse déclaration.
  | "garde_echue"
  | "indisponible"
  | "fausse_declaration"
  // Doublon clos par la garde (`MOTIF_DOUBLON_CLOS`, garde-repository.ts).
  | "garde_doublon_clos"
  // Régime appel : entreprise déjà occupée à la réception, demande rendue à l'équipe (`MOTIF_OCCUPEE_A_LA_RECEPTION`).
  | "occupee_a_reception"
  // Régime appel (échéance-appel.ts) : offre ou option échue ; ligne sans promesse client rendue sans prise en charge.
  | "appel_echu"
  | "appel_sans_offre"
  // Régime appel (cloture-autre-declaration.ts) : un autre apporteur a réservé l'entreprise pendant la proposition ou l'option.
  | "autre_declaration";

/**
 * Motifs d'arrêt des relances (`relancesMotif`) : la seule liste de référence. Colonne texte libre,
 * pas d'énumération en base : toute valeur écrite par `relances.ts` doit figurer ici.
 */
export const LIBELLES_MOTIF_ARRET = {
  visio: "visio réservée",
  joint: "client joint",
  repondu_ailleurs: "répondu ailleurs",
  archivee: "demande archivée",
  opposition: "opposition",
  rappele: "client rappelé",
  close: "demande close",
  retenu: "adresse retenue",
  attribuee: "demande attribuée",
  autre_apporteur: "entreprise réservée par un autre apporteur",
} as const;

export type MotifArret = keyof typeof LIBELLES_MOTIF_ARRET;

export interface LigneRappel {
  informe: string;
  creeAt: Date;
  transmiseAt: Date | null;
  fenetreRappelFinAt: Date | null;
  rappelPersonneAt: Date | null;
  repriseAt: Date | null;
  repriseMotif: MotifReprise | null;
  rappelAxionAt: Date | null;
  rappelAxionIssue: "joint" | "pas_joint" | null;
  relance1At: Date | null;
  relance2At: Date | null;
  relancesMotif: string | null;
  calendlyEventId: string | null;
  issue: string;
  /** Régime de la ligne (vide = ancienne). Absent des appelants qui ne le lisent pas : traité comme vide. */
  regime?: string | null;
  /**
   * Régime appel : date du clic « Je prends » (PAS celle du contact : le contact, c'est `rappelPersonneAt`). Elle ne décide
   * d'aucun état ici ; elle ne sert qu'au masque des coordonnées et aux libellés.
   */
  appelPrisAt?: Date | null;
  /** Régime appel : fin de l'option ou de l'essai en cours. */
  appelJusquAt?: Date | null;
  /** Régime appel : « option », « essai » ou vide (offre encore ouverte, non prise). */
  appelEtat?: string | null;
  /** Régime appel : heure limite de l'offre, tant qu'elle n'est pas prise. */
  gardeJusquAt?: Date | null;
  /**
   * Une attribution de l'équipe (console) est écrite pour cette demande, QUEL QUE SOIT son régime, y compris l'ancien
   * régime né du formulaire. Absent des appelants qui ne le lisent pas : traité comme faux.
   */
  attribueeParEquipe?: boolean;
}

export interface ContexteRappel {
  emailNonRemis: boolean;
  prenom: string;
}

export interface EtatRappel {
  phase: "fenetre" | "axion_maintenant" | "alerte" | "relance" | "rappele" | "termine";
  rang: 1 | 2 | 3 | 4 | 5 | 6;
  debutTour: Date | null;
  finFenetre: Date | null;
  minutesOuvreesRestantes: number | null;
  minutesOuvreesTourAxion: number | null;
  rappelePar: "personne" | "axion" | null;
  sousEtat: "j2_prevue" | "j2_envoyee" | "j7_envoyee" | null;
  motifFin:
    "visio" | "issue" | "relances_finies" | "arret" | "autre_apporteur" | "attribuee" | null;
}

const ARRETS = ["archivee", "opposition", "repondu_ailleurs"];

function vide(): Omit<EtatRappel, "phase" | "rang"> {
  return {
    debutTour: null,
    finFenetre: null,
    minutesOuvreesRestantes: null,
    minutesOuvreesTourAxion: null,
    rappelePar: null,
    sousEtat: null,
    motifFin: null,
  };
}

function motifDeFin(l: LigneRappel): EtatRappel["motifFin"] {
  if (l.issue !== "en_cours") return "issue";
  // Régime appel : demande close parce qu'un AUTRE apporteur a réservé l'entreprise (`cloture-autre-declaration.ts`).
  // Terminée : aucune prise en charge par l'équipe, aucune relance du client.
  if (
    l.appelEtat === "close_autre" ||
    (l.regime === "appel_v4" && l.repriseMotif === "autre_declaration")
  )
    return "autre_apporteur";
  // Régime appel : demande attribuée à un apporteur par la console (même apporteur : `attribuee`, autre : `forcee`).
  // Terminée pour l'équipe : ni file « à appeler », ni alerte. L'appel du client a pu ne pas être noté : voir `clientAppeleNote`.
  if (l.regime === "appel_v4" && (l.appelEtat === "attribuee" || l.appelEtat === "forcee"))
    return "attribuee";
  // Quel que soit le régime : une attribution de l'équipe est écrite pour la demande (ancien régime compris).
  if (l.attribueeParEquipe === true) return "attribuee";
  if (l.calendlyEventId || l.relancesMotif === "visio") return "visio";
  if (l.relancesMotif && ARRETS.includes(l.relancesMotif)) return "arret";
  if (l.relance2At && (l.rappelAxionAt || l.rappelPersonneAt)) return "relances_finies";
  return null;
}

/** Un échange avec le client est noté : contact de la personne, ou client joint par l'équipe. */
export function clientAppeleNote(
  l: Pick<LigneRappel, "rappelPersonneAt" | "rappelAxionIssue">,
): boolean {
  return l.rappelAxionIssue === "joint" || l.rappelPersonneAt !== null;
}

/** Début du tour d'Axion-IA.com : reprise inscrite, sinon fin de fenêtre, sinon réception. */
function debutDuTour(l: LigneRappel): Date {
  return l.repriseAt ?? l.fenetreRappelFinAt ?? l.creeAt;
}

function fenetreAppel(fin: Date, maintenant: Date): EtatRappel {
  return {
    ...vide(),
    phase: "fenetre",
    rang: 3,
    finFenetre: fin,
    minutesOuvreesRestantes: minutesOuvreesEntre(maintenant, fin),
  };
}

export function etatRappel(l: LigneRappel, contexte: ContexteRappel, maintenant: Date): EtatRappel {
  const fin = motifDeFin(l);
  if (fin) return { ...vide(), phase: "termine", rang: 6, motifFin: fin };

  if (l.rappelAxionIssue === "joint" || l.rappelPersonneAt) {
    return {
      ...vide(),
      phase: "rappele",
      rang: 5,
      rappelePar: l.rappelAxionIssue === "joint" ? "axion" : "personne",
    };
  }

  if (l.rappelAxionIssue === "pas_joint") {
    const sousEtat = l.relance2At ? "j7_envoyee" : l.relance1At ? "j2_envoyee" : "j2_prevue";
    return { ...vide(), phase: "relance", rang: 4, sousEtat };
  }

  // Régime appel (appel_v4) ou régime INCONNU de cette version : le clic « Je prends » n'est pas un contact. Ordre : 1 fin, 2 rappelé,
  // 3 pas joint (ci-dessus), 4 reprise → équipe, 5 option/essai en cours → fenêtre, 6 offre ouverte et e-mail remis → fenêtre,
  // 7 sinon → équipe. Un régime inconnu ne passe jamais par 5 ni 6 : une demande n'est jamais cachée. Vide et garde_v3 : inchangés.
  if (l.regime && l.regime !== "garde_v3") {
    if (l.regime === "appel_v4" && !l.repriseAt) {
      const t = maintenant.getTime();
      if (
        (l.appelEtat === "option" || l.appelEtat === "essai") &&
        l.appelJusquAt &&
        t < l.appelJusquAt.getTime()
      ) {
        return fenetreAppel(l.appelJusquAt, maintenant);
      }
      if (
        !l.appelEtat &&
        l.gardeJusquAt &&
        t < l.gardeJusquAt.getTime() &&
        !contexte.emailNonRemis
      ) {
        return fenetreAppel(l.gardeJusquAt, maintenant);
      }
    }
    const debutTour = l.repriseAt ?? l.appelJusquAt ?? l.gardeJusquAt ?? l.creeAt;
    const minutesTour = minutesOuvreesEntre(debutTour, maintenant);
    const alerte = minutesTour >= ALERTE_NON_RECONTACTE_MINUTES_OUVREES;
    return {
      ...vide(),
      phase: alerte ? "alerte" : "axion_maintenant",
      rang: alerte ? 1 : 2,
      debutTour,
      minutesOuvreesTourAxion: minutesTour,
    };
  }

  const fenetreOuverte =
    l.fenetreRappelFinAt !== null &&
    maintenant.getTime() < l.fenetreRappelFinAt.getTime() &&
    l.repriseAt === null &&
    !contexte.emailNonRemis;
  if (fenetreOuverte && l.fenetreRappelFinAt) {
    return {
      ...vide(),
      phase: "fenetre",
      rang: 3,
      finFenetre: l.fenetreRappelFinAt,
      minutesOuvreesRestantes: minutesOuvreesEntre(maintenant, l.fenetreRappelFinAt),
    };
  }

  const debutTour = debutDuTour(l);
  const minutesTour = minutesOuvreesEntre(debutTour, maintenant);
  const alerte = minutesTour >= ALERTE_NON_RECONTACTE_MINUTES_OUVREES;
  return {
    ...vide(),
    phase: alerte ? "alerte" : "axion_maintenant",
    rang: alerte ? 1 : 2,
    debutTour,
    finFenetre: l.fenetreRappelFinAt,
    minutesOuvreesTourAxion: minutesTour,
  };
}
