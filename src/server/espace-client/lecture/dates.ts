/**
 * Espace client (ADR 0086, lot L9) : les prochaines dates de l'entreprise. PURE, l'heure est un paramètre.
 *
 * Une date reste « à venir » tout son jour, à Paris : une séance ne disparaît pas le matin même.
 */
import { dayKeyInParis, fromParisLocalInput } from "@/lib/calendar-grid";
import type { PrestationVue } from "@/server/qualiopi/espace-client/vue-prestations";

export const MAX_DATES = 5;

/** Rien d'autre ne sort d'une rencontre : ni objet, ni lieu, ni lien, ni participant. */
export interface RencontreVue {
  readonly id: string;
  /** Pour le jour seulement : l'heure ne s'affiche jamais. */
  readonly debutPrevu: Date;
}

export type DateAVenir =
  | {
      readonly genre: "seance" | "mission";
      readonly id: string;
      readonly dateDebut: Date;
      readonly dateFin: Date;
      readonly prestation: { readonly cle: string; readonly libelle: string };
    }
  | { readonly genre: "rencontre"; readonly id: string; readonly dateDebut: Date };

/** Minuit à Paris, le jour de `maintenant`. Juste aux deux changements d'heure. */
export function debutDuJourParis(maintenant: Date): Date {
  const debut = fromParisLocalInput(`${dayKeyInParis(maintenant)}T00:00`);
  if (debut === null) throw new Error("début du jour illisible");
  return debut;
}

/** Une tâche de fond passe en `en_cours` la séance du jour, dès le matin : elle reste affichée ce jour-là. */
const A_VENIR: ReadonlySet<string> = new Set(["planifiee", "en_cours"]);

/** La plus proche d'abord. Ni reportée, ni annulée, ni réalisée. */
export function datesAVenir(
  prestations: readonly Pick<PrestationVue, "cle" | "libelle" | "sessions" | "missions">[],
  rencontres: readonly RencontreVue[],
  maintenant: Date,
): readonly DateAVenir[] {
  const depuis = debutDuJourParis(maintenant);
  const executions = prestations.flatMap(({ cle, libelle, sessions, missions }) => {
    const vers =
      (genre: "seance" | "mission") =>
      (x: PrestationVue["missions"][number]): DateAVenir[] =>
        A_VENIR.has(x.statut)
          ? [
              {
                genre,
                id: x.id,
                dateDebut: x.dateDebut,
                dateFin: x.dateFin,
                prestation: { cle, libelle },
              },
            ]
          : [];
    return [...sessions.flatMap(vers("seance")), ...missions.flatMap(vers("mission"))];
  });
  const autres = rencontres.map((r): DateAVenir => ({
    genre: "rencontre",
    id: r.id,
    dateDebut: r.debutPrevu,
  }));
  return [...executions, ...autres]
    .filter((d) => d.dateDebut >= depuis)
    .sort((a, b) => a.dateDebut.getTime() - b.dateDebut.getTime() || (a.id < b.id ? -1 : 1))
    .slice(0, MAX_DATES);
}
