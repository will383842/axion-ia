/**
 * LA règle de la moyenne publique de satisfaction, à un seul endroit (ADR 0086, « Moyenne publique » ;
 * ADR 0087). PUR. Lue par la fiche d'une formation et par la synthèse annuelle.
 *
 * Une moyenne publique est une somme d'UNITÉS, prises en entier ou pas du tout :
 *   · un groupe de 5 réponses (ADR 0087), pour les sessions qui ne sont restituées à aucune entreprise ;
 *   · un LOT de sessions restituables ENTIÈRES (lot L8), pour les autres.
 *
 * Une entreprise connaît la moyenne de ses salariés. Par soustraction, elle ne doit jamais isoler moins de
 * 5 réponses venues d'autres entreprises : ni dans la moyenne affichée (`notesRetenues`), ni dans l'écart
 * entre deux états successifs, qui est toujours fait d'unités entières (`lotEstSur`).
 */
import { SEUIL_AGREGAT } from "@/server/qualiopi/espace-client/agregats";

import { SEUIL_FIABILITE } from "./calcul";

/** Une réponse au questionnaire à chaud, telle que lue en base. */
export interface ReponseNotee {
  readonly id: string;
  readonly reponduAt: Date | null;
  readonly noteGlobale: number | null;
}

export interface SessionRestituable {
  /** `null` : pas encore restituée, ou employeur pas encore connu. La session attend, sinon une réponse tardive se lirait par différence. */
  readonly publieLe: Date | null;
  /** Une ligne par entreprise. `effectif` : notes restituées, `null` si la note est masquée. */
  readonly lignes: ReadonlyArray<{
    /** Fiche principale, quel que soit son type aujourd'hui ; `null` si la chaîne de fusions est illisible. */
    readonly entreprise: string | null;
    readonly effectif: number | null;
  }>;
}

export interface ContexteRestitutions {
  /** Par réponse. `entreprise` : fiche principale de l'employeur, `null` s'il n'est pas connu. */
  readonly origines: ReadonlyMap<
    string,
    { readonly sessionId: string; readonly entreprise: string | null }
  >;
  /** Les seules sessions restituables au sens de L8. */
  readonly restituables: ReadonlyMap<string, SessionRestituable>;
}

interface NoteRetenue<R> {
  readonly reponse: R;
  readonly note: number;
}

export interface Unite<R> {
  readonly notes: ReadonlyArray<NoteRetenue<R>>;
  /** Entreprises à qui une part de l'unité est restituée. Vide pour un groupe de 5. */
  readonly lectrices: ReadonlyArray<string | null>;
}

/** Notes valides, dans l'ordre stable (`reponduAt` croissant, puis `id`), refait ici sans se fier à l'ordre reçu. */
function notesValides<R extends ReponseNotee>(reponses: ReadonlyArray<R>) {
  return reponses
    .flatMap((reponse) => {
      const { id, reponduAt, noteGlobale: note } = reponse;
      return reponduAt !== null && note !== null && Number.isFinite(note) && note >= 1 && note <= 5
        ? [{ id, instant: reponduAt.getTime(), note, reponse }]
        : [];
    })
    .sort((a, b) => a.instant - b.instant || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * Les groupes complets de `SEUIL_FIABILITE` réponses (ADR 0087). Moins d'un groupe : tableau vide. C'est
 * l'ordre stable qui garantit qu'une réponse de plus ne change ni la moyenne ni le nombre affichés.
 */
function groupesPubliables<R extends ReponseNotee>(reponses: ReadonlyArray<R>): Unite<R>[] {
  const valides = notesValides(reponses);
  return Array.from({ length: Math.floor(valides.length / SEUIL_FIABILITE) }, (_, g) => ({
    notes: valides
      .slice(g * SEUIL_FIABILITE, (g + 1) * SEUIL_FIABILITE)
      .map(({ reponse, note }) => ({ reponse, note })),
    lectrices: [],
  }));
}

/** Réponses venues d'une AUTRE entreprise connue. Un employeur inconnu ne compte pas. */
function autresQue(
  entreprise: string,
  notes: ReadonlyArray<NoteRetenue<ReponseNotee>>,
  { origines }: ContexteRestitutions,
): number {
  return notes.filter(({ reponse }) => {
    const autre = origines.get(reponse.id)?.entreprise ?? null;
    return autre !== null && autre !== entreprise;
  }).length;
}

interface SessionEntiere<R> extends SessionRestituable {
  readonly notes: ReadonlyArray<NoteRetenue<R>>;
}

/**
 * L'arrivée du lot dans la moyenne n'apprend-elle rien de plus à ses lectrices ? Pour chacune : ou bien le
 * lot est exactement ce qui lui est déjà restitué, ou bien il contient 5 réponses d'autres entreprises.
 */
function lotEstSur<R extends ReponseNotee>(
  sessions: ReadonlyArray<SessionEntiere<R>>,
  contexte: ContexteRestitutions,
): boolean {
  const notes = sessions.flatMap((s) => s.notes);
  // ADR 0087 : pour tous les autres lecteurs, l'écart porte lui aussi sur au moins 5 réponses.
  if (notes.length < SEUIL_FIABILITE) return false;
  return lectricesDe(sessions).every((e) => {
    // On ignore qui a lu : aucune comparaison possible. La session et les suivantes attendent.
    if (e === null) return false;
    const dejaConnu = sessions.every((s) => {
      const siennes = s.lignes.filter((l) => l.entreprise === e);
      // Deux lignes (fiches fusionnées depuis) : l'espace n'affiche alors aucun chiffre.
      return siennes.length === 1 && siennes[0]?.effectif === s.notes.length;
    });
    return dejaConnu || autresQue(e, notes, contexte) >= SEUIL_AGREGAT;
  });
}

const lectricesDe = (sessions: ReadonlyArray<SessionRestituable>): (string | null)[] => [
  ...new Set(sessions.flatMap((s) => s.lignes.map((l) => l.entreprise))),
];

/**
 * Les sessions restituées, entières, réunies en lots dans l'ordre de leur publication : une session publiée
 * demain ne change donc aucun lot déjà formé. Celles qui ne ferment pas un lot sûr attendent les suivantes.
 */
function lotsDeSessions<R extends ReponseNotee>(
  parSession: ReadonlyMap<string, ReadonlyArray<R>>,
  contexte: ContexteRestitutions,
): Unite<R>[] {
  const entieres = [...parSession]
    .flatMap(([id, reponses]) => {
      const s = contexte.restituables.get(id);
      if (!s || s.publieLe === null) return [];
      const { publieLe, lignes } = s;
      // Les mêmes réponses que la restitution : une réponse plus tardive n'est jamais comptée.
      const notes = notesValides(
        reponses.filter((r) => r.reponduAt !== null && r.reponduAt <= publieLe),
      );
      return notes.length === 0
        ? []
        : [{ id, instant: publieLe.getTime(), publieLe, lignes, notes }];
    })
    .sort((a, b) => a.instant - b.instant || (a.id < b.id ? -1 : 1));

  const lots: Unite<R>[] = [];
  let enCours: typeof entieres = [];
  for (const s of entieres) {
    enCours.push(s);
    if (!lotEstSur(enCours, contexte)) continue;
    lots.push({
      notes: enCours.flatMap((x) => x.notes.map(({ reponse, note }) => ({ reponse, note }))),
      lectrices: lectricesDe(enCours),
    });
    enCours = [];
  }
  return lots;
}

/**
 * Les unités d'UNE formation, toutes années confondues. `contexte` à `null` (restitution éteinte, ou aucune
 * session restituable) : les groupes de 5 de l'ADR 0087, sans aucun changement.
 */
export function unitesDeLaFormation<R extends ReponseNotee>(
  reponses: ReadonlyArray<R>,
  contexte: ContexteRestitutions | null,
): Unite<R>[] {
  if (contexte === null) return groupesPubliables(reponses);
  const ordinaires: R[] = [];
  const parSession = new Map<string, R[]>();
  for (const r of reponses) {
    const sessionId = contexte.origines.get(r.id)?.sessionId;
    // Une réponse apparue entre deux lectures : on ignore si sa session est restituable, elle attend.
    if (sessionId === undefined) continue;
    if (!contexte.restituables.has(sessionId)) ordinaires.push(r);
    else parSession.set(sessionId, [...(parSession.get(sessionId) ?? []), r]);
  }
  return [...groupesPubliables(ordinaires), ...lotsDeSessions(parSession, contexte)];
}

/**
 * Les notes de la moyenne affichée. Un lot n'y reste que si, pour chacune de ses lectrices, la moyenne porte
 * sur au moins 5 réponses d'autres entreprises. Retirer un lot peut en condamner un autre : on recommence
 * jusqu'à ce que rien ne bouge. Le résultat ne dépend pas de l'ordre.
 */
export function notesRetenues<R extends ReponseNotee>(
  unites: ReadonlyArray<Unite<R>>,
  contexte: ContexteRestitutions | null,
): number[] {
  let retenues = unites;
  while (contexte !== null) {
    const notes = retenues.flatMap((u) => u.notes);
    const suivantes = retenues.filter((u) =>
      u.lectrices.every((e) => e !== null && autresQue(e, notes, contexte) >= SEUIL_AGREGAT),
    );
    if (suivantes.length === retenues.length) break;
    retenues = suivantes;
  }
  return retenues.flatMap((u) => u.notes.map((n) => n.note));
}
