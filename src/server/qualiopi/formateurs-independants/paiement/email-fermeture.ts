/**
 * L11e / L8-5 — l'e-mail de fermeture d'une mission (F30, F31), écrit à UN seul
 * endroit : le moteur l'envoie, l'écran « Missions » le remet en file. Pur.
 */

export interface MissionDeFermeture {
  readonly trainer: { readonly prenom: string };
  readonly session: {
    readonly titreSession: string;
    readonly dateDebut: Date;
    readonly jours: ReadonlyArray<{ readonly date: Date }>;
  };
}

export type CauseAvecEmail = "changement_formateur" | "session_annulee";

/**
 * Ce que F30 dit au formateur (texte à valider avec la variante). Seul le
 * changement de formateur l'envoie : une annulation envoie F31, un report
 * n'envoie rien (08b §3.4).
 */
const MOTIF_F30 = "autre choix d'Axion";

const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

export function emailDeFermeture(m: MissionDeFermeture, cause: CauseAvecEmail, etape: number) {
  const premier = m.session.jours.map((j) => j.date.toISOString().slice(0, 10)).sort()[0];
  const date = DATE_LONGUE.format(
    premier !== undefined ? new Date(`${premier}T12:00:00.000Z`) : m.session.dateDebut,
  );
  return {
    gabarit:
      cause === "session_annulee"
        ? ("formateur-formation-annulee" as const)
        : ("formateur-mission-retiree" as const),
    payload: {
      prenom: m.trainer.prenom,
      etape,
      valeurs: {
        intitulé: m.session.titreSession,
        date,
        ...(cause === "changement_formateur" ? { motif: MOTIF_F30 } : {}),
      },
    },
  };
}
