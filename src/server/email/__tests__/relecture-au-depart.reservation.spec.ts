/**
 * @vitest-environment node
 *
 * Accusé, point des 10 jours et fin de réservation : l'état est relu AU DÉPART.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  presentation: vi.fn(),
  reservation: vi.fn(),
  apporteur: vi.fn(),
  retrait: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findUnique: m.presentation },
    presentationReservation: { findUnique: m.reservation },
    apporteurReseau: { findUnique: m.apporteur },
  },
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-eligibilite", () => ({
  aUnRetrait: m.retrait,
  eligibiliteInvitationPage: vi.fn(),
}));

import { RELECTURES_AU_DEPART, type JobAuDepart } from "../relecture-au-depart";

const TERME = new Date("2027-01-24T12:00:00Z");
const DATE = "24 janvier 2027";
const ACTIF = { statut: "signe", resilieAt: null, effaceLe: null };
const LIGNE = { reserveeJusquAt: TERME, rendezVousPrisAt: null, echueAt: null };

const CAS = [
  { gabarit: "apporteur-declaration-accuse", statut: "reservee", champ: "dateFin", rdv: false },
  { gabarit: "apporteur-reservation-j10", statut: "reservee", champ: "dateFin", rdv: true },
  { gabarit: "apporteur-reservation-terminee", statut: "terminee", champ: "dateTerme", rdv: true },
] as const;

beforeEach(() => {
  vi.stubEnv("APPORTEURS_DECLARATION_EMAILS_ENABLED", "true");
  m.presentation.mockReset();
  m.reservation.mockReset();
  m.apporteur.mockReset().mockResolvedValue(ACTIF);
  m.retrait.mockReset().mockResolvedValue(false);
});
afterEach(() => vi.unstubAllEnvs());

describe.each(CAS)("relecture au départ — $gabarit", ({ gabarit, statut, champ, rdv }) => {
  const job = (surcharge: Partial<JobAuDepart> = {}): JobAuDepart => ({
    template: gabarit,
    entityType: "PresentationEntreprise",
    entityId: "pres-1",
    payload: { [champ]: DATE },
    ...surcharge,
  });
  const lire = (j: JobAuDepart = job()) => RELECTURES_AU_DEPART.get(gabarit)!(j);
  const echue = statut === "terminee" ? new Date("2027-01-25T00:00:00Z") : null;

  beforeEach(() => {
    m.presentation.mockResolvedValue({ statut, apporteurId: "app-1" });
    m.reservation.mockResolvedValue({ ...LIGNE, echueAt: echue });
  });

  it("état inchangé : l'envoi part", async () => {
    expect(await lire()).toBeNull();
    expect(m.apporteur).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "app-1" } }));
  });

  it.each([undefined, "false", "1", "TRUE"])("interrupteur = %j : retenu", async (v) => {
    vi.stubEnv("APPORTEURS_DECLARATION_EMAILS_ENABLED", v);
    expect(await lire()).toContain("APPORTEURS_DECLARATION_EMAILS_ENABLED");
  });

  it("présentation supprimée : retenu", async () => {
    m.presentation.mockResolvedValue(null);
    expect(await lire()).toBe("la présentation n'existe plus");
  });

  it.each(["deja_connue", "hors_champ", "dementie", "confirmee"])(
    "présentation passée à « %s » : retenu",
    async (autre) => {
      m.presentation.mockResolvedValue({ statut: autre, apporteurId: "app-1" });
      expect(await lire()).toContain(autre);
    },
  );

  it.each([
    ["absent", null],
    ["effacé", { ...ACTIF, effaceLe: new Date() }],
    ["résilié", { ...ACTIF, resilieAt: new Date() }],
    ["non signé", { ...ACTIF, statut: "resilie" }],
  ])("apporteur %s : retenu", async (_cas, a) => {
    m.apporteur.mockResolvedValue(a);
    expect(await lire()).toBe("l'apporteur n'est plus actif");
  });

  it("apporteur retiré : retenu", async () => {
    m.retrait.mockResolvedValue(true);
    expect(await lire()).toContain("retrait");
  });

  it("réservation disparue : retenu", async () => {
    m.reservation.mockResolvedValue(null);
    expect(await lire()).toBe("la réservation n'existe plus");
  });

  it(`rendez-vous pris : ${rdv ? "retenu" : "l'accusé part"}`, async () => {
    m.reservation.mockResolvedValue({ ...LIGNE, echueAt: echue, rendezVousPrisAt: new Date() });
    expect(await lire()).toBe(rdv ? "un rendez-vous a été pris" : null);
  });

  it("terme changé : retenu", async () => {
    m.reservation.mockResolvedValue({
      ...LIGNE,
      echueAt: echue,
      reserveeJusquAt: new Date("2027-01-10T12:00:00Z"),
    });
    expect(await lire()).toBe("le terme de la réservation a changé");
  });

  it("ancienne charge sans date : l'envoi part", async () => {
    expect(await lire(job({ payload: { prenom: "Camille" } }))).toBeNull();
  });

  it("job sans présentation liée : il part comme avant", async () => {
    expect(await lire(job({ entityType: undefined, entityId: undefined }))).toBeNull();
    expect(m.presentation).not.toHaveBeenCalled();
  });

  it.each(["presentation", "apporteur", "reservation"] as const)(
    "lecture « %s » en panne : lève, jamais un arrêt silencieux",
    async (lecture) => {
      m[lecture].mockRejectedValue(new Error("base muette"));
      await expect(lire()).rejects.toThrow("base muette");
    },
  );
});

it("fin de réservation : échéance effacée, retenu", async () => {
  m.presentation.mockResolvedValue({ statut: "terminee", apporteurId: "app-1" });
  m.reservation.mockResolvedValue(LIGNE);
  const r = await RELECTURES_AU_DEPART.get("apporteur-reservation-terminee")!({
    template: "apporteur-reservation-terminee",
    entityType: "PresentationEntreprise",
    entityId: "pres-1",
    payload: { dateTerme: DATE },
  });
  expect(r).toBe("la réservation n'est plus terminée");
});
