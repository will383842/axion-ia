// Jeux de données de « Mon activité » (DS-10) : bâtis avec `assemblerStats`, comme la page réelle.
import {
  assemblerStats,
  type CommissionStat,
  type PresentationStat,
} from "@/features/apporteurs-reseau/stats-espace";

export const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
export const JETON = "jeton-valide";
export const MAINTENANT = new Date("2026-12-10T10:00:00Z");

const pres = (
  id: string,
  recueAt: string,
  statut: string,
  confirmeeAt: string | null = null,
): PresentationStat => ({
  id,
  recueAt: new Date(recueAt),
  statut,
  confirmeeAt: confirmeeAt ? new Date(confirmeeAt) : null,
});

const comm = (o: Partial<CommissionStat>): CommissionStat => ({
  presentationId: "p1",
  presentationApporteurId: ID,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 50_000,
  statut: "versee",
  verseeAt: new Date("2026-11-20T10:00:00Z"),
  ...o,
});

const PRESENTATIONS = [
  pres("p1", "2026-09-05T10:00:00Z", "terminee", "2026-09-10T10:00:00Z"),
  pres("p2", "2026-10-06T10:00:00Z", "confirmee", "2026-10-09T10:00:00Z"),
  pres("p3", "2026-11-07T10:00:00Z", "reservee"),
  pres("p4", "2026-11-09T10:00:00Z", "reservee"),
];
const COMMISSIONS = [
  comm({ montantCents: 250_000, activite: "audit", verseeAt: new Date("2026-10-20T10:00:00Z") }),
  comm({ presentationId: "p2", montantCents: 100_000, verseeAt: new Date("2026-11-20T10:00:00Z") }),
];

export const vueActivite = (n: number) =>
  assemblerStats(ID, MAINTENANT, n, PRESENTATIONS, [], COMMISSIONS, false);

/** La fenêtre d'AVANT : un mois plus clair. */
export const vueAvant = (n: number) =>
  assemblerStats(
    ID,
    new Date("2026-06-10T10:00:00Z"),
    n,
    [pres("a1", "2026-05-05T10:00:00Z", "terminee", "2026-05-10T10:00:00Z")],
    [],
    [],
    false,
  );

export const vueVide = (n: number) => assemblerStats(ID, MAINTENANT, n, [], [], [], false);
