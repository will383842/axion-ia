/**
 * @vitest-environment node
 *
 * Point des 10 jours retenu au départ (ligne « annulé ») : une seule reprise, quand la
 * condition est levée et que la fenêtre est encore ouverte.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = { jobId: string; status: string; error: string | null };

const h = vi.hoisted(() => ({
  journal: [] as Ligne[],
  envois: [] as Array<Record<string, unknown>>,
  statut: "reservee",
  propositions: 0,
  rendezVousPrisAt: null as Date | null,
  statutApporteur: "signe",
  verdict: { retenu: false } as { retenu: boolean; motif?: string },
}));

type Filtre = string | { not?: string; notIn?: string[] } | undefined;
const correspond = (status: string, f: Filtre) =>
  f === undefined ||
  (typeof f === "string" ? status === f : status !== f.not && !(f.notIn ?? []).includes(status));

vi.mock("@/lib/prisma", () => {
  type Where = { jobId: string; status?: Filtre; error?: { startsWith: string } };
  const lignes = (w: Where) =>
    h.journal.filter(
      (l) =>
        l.jobId === w.jobId &&
        correspond(l.status, w.status) &&
        (!w.error || (l.error ?? "").startsWith(w.error.startsWith)),
    );
  return {
    prisma: {
      emailLog: { count: async ({ where }: { where: Where }) => lignes(where).length },
      presentationEntreprise: {
        findUnique: async () => ({
          id: "p1",
          statut: h.statut,
          apporteurId: "a1",
          denomination: "Atelier Lumen",
          apporteur: {
            id: "a1",
            prenom: "Camille",
            nom: "Durand",
            email: "camille@exemple.invalid",
            siren: null,
            versionLien: 1,
          },
        }),
      },
      presentationReservation: {
        findUnique: async () => ({
          reserveeJusquAt: new Date("2027-01-24T22:59:59.999Z"),
          rendezVousPrisAt: h.rendezVousPrisAt,
          echueAt: h.statut === "terminee" ? new Date("2027-01-25T00:00:00Z") : null,
        }),
      },
      apporteurReseau: {
        findUnique: async () => ({ statut: h.statutApporteur, resilieAt: null, effaceLe: null }),
      },
      propositionRendezVousPresentation: {
        findMany: async () =>
          Array.from({ length: h.propositions }, (_, i) => ({
            prisAt: new Date("2027-01-12T10:00:00Z"),
            rendezVousCle: `calendly:ev-${i}`,
          })),
      },
      annulationRendezVousPresentation: { findMany: async () => [] },
    },
  };
});
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("../jeton", () => ({ urlDossier: () => "https://exemple.invalid/dossier" }));
vi.mock("../signaler", () => ({ signalerErreurReseau: () => undefined }));
vi.mock("../page-equipe-eligibilite", () => ({
  aUnRetrait: async () => false,
  eligibiliteInvitationPage: vi.fn(),
}));
vi.mock("@/server/email/verdict-envoi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  verdictAvantEnvoi: async () => h.verdict,
}));
// Comme le journal et la file réels : un `jobId` déjà connu n'est ni rejournalisé ni rejoué.
vi.mock("../envois", () => ({
  envoyer: async (e: Record<string, unknown>) => {
    const jobId = String(e["jobId"]);
    if (!h.journal.some((l) => l.jobId === jobId)) {
      h.journal.push({ jobId, status: "pending", error: null });
      h.envois.push(e);
    }
    return "envoye";
  },
}));

import { RELECTURES_AU_DEPART } from "@/server/email/relecture-au-depart";

import { dejaEnvoye } from "../commissions";
import {
  envoyerAccuseDeclaration,
  envoyerFinReservation,
  envoyerRappelDixJours,
  jobIdReservationJ10,
} from "../emails-reservation";
import { estEnvoiAutomatique } from "../libelle-gabarit";

const TERME = new Date("2027-01-24T22:59:59.999Z");
const J10 = new Date("2027-01-14T23:30:00Z");
const LENDEMAIN = new Date("2027-01-15T23:30:00Z");
const HORS_FENETRE = new Date("2027-01-17T23:30:00Z");
const CLE = jobIdReservationJ10("p1", TERME);
const rappel = (le: Date) => envoyerRappelDixJours("p1", le);

/** Le worker : relecture RÉELLE au départ, puis « annulé » ou « envoyé ». */
async function departDuWorker(): Promise<void> {
  for (const e of h.envois) {
    const ligne = h.journal.find((l) => l.jobId === e["jobId"])!;
    if (ligne.status !== "pending") continue;
    const motif = await RELECTURES_AU_DEPART.get(String(e["gabarit"]))!({
      template: String(e["gabarit"]),
      entityType: String(e["entityType"]),
      entityId: String(e["entityId"]),
      payload: e["payload"],
    });
    ligne.status = motif === null ? "sent" : "cancelled";
    ligne.error = motif === null ? null : `Retenu à l'envoi : ${motif}`;
  }
}
const partis = () => h.journal.filter((l) => l.status === "sent").map((l) => l.jobId);

beforeEach(() => {
  h.journal.length = 0;
  h.envois.length = 0;
  h.statut = "reservee";
  h.propositions = 0;
  h.rendezVousPrisAt = null;
  h.statutApporteur = "signe";
  h.verdict = { retenu: false };
  vi.stubEnv("APPORTEURS_DECLARATION_EMAILS_ENABLED", "true");
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(J10);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

/** Premier envoi retenu au départ parce qu'un rendez-vous est proposé. */
async function retenuParProposition(): Promise<void> {
  expect(await rappel(J10)).toBe(true);
  h.propositions = 1;
  await departDuWorker();
  expect(h.journal).toEqual([expect.objectContaining({ jobId: CLE, status: "cancelled" })]);
}

describe("point des 10 jours retenu au départ", () => {
  it("condition levée : un seul nouvel envoi, sous la clé de reprise", async () => {
    await retenuParProposition();
    h.propositions = 0;
    vi.setSystemTime(LENDEMAIN);
    expect(await rappel(LENDEMAIN)).toBe(true);
    expect(await rappel(LENDEMAIN)).toBe(false);
    await departDuWorker();
    expect(await rappel(LENDEMAIN)).toBe(false);
    expect(partis()).toEqual([`${CLE}-r2`]);
    expect(h.envois).toHaveLength(2);
    expect(estEnvoiAutomatique(`${CLE}-r2`)).toBe(true);
  });

  it.each([
    ["proposition toujours en attente", () => undefined],
    ["rendez-vous pris", () => ((h.propositions = 0), (h.rendezVousPrisAt = new Date()))],
    ["apporteur inactif", () => ((h.propositions = 0), (h.statutApporteur = "resilie"))],
    ["opposition", () => ((h.propositions = 0), (h.verdict = { retenu: true, motif: "oppose" }))],
  ])("%s : rien, et la reprise n'est pas consommée", async (_cas, poser) => {
    await retenuParProposition();
    poser();
    expect(await rappel(LENDEMAIN)).toBe(false);
    expect(h.envois).toHaveLength(1);
    h.propositions = 0;
    h.rendezVousPrisAt = null;
    h.statutApporteur = "signe";
    h.verdict = { retenu: false };
    expect(await rappel(LENDEMAIN)).toBe(true);
  });

  it("condition levée hors fenêtre : rien", async () => {
    await retenuParProposition();
    h.propositions = 0;
    vi.setSystemTime(HORS_FENETRE);
    expect(await rappel(HORS_FENETRE)).toBe(false);
    expect(h.envois).toHaveLength(1);
  });

  it("reprise elle aussi retenue : pas de troisième envoi", async () => {
    await retenuParProposition();
    h.propositions = 0;
    expect(await rappel(LENDEMAIN)).toBe(true);
    h.propositions = 1;
    await departDuWorker();
    h.propositions = 0;
    expect(await rappel(LENDEMAIN)).toBe(false);
    expect(h.envois).toHaveLength(2);
    expect(partis()).toEqual([]);
  });

  it("annulation manuelle (pas une retenue au départ) : rien", async () => {
    h.journal.push({ jobId: CLE, status: "cancelled", error: null });
    expect(await rappel(J10)).toBe(false);
    expect(h.envois).toHaveLength(0);
  });

  it.each(["sent", "pending", "bounced"])("ligne « %s » : rien", async (status) => {
    h.journal.push({ jobId: CLE, status: "cancelled", error: "Retenu à l'envoi : x" });
    h.journal.push({ jobId: CLE, status, error: null });
    expect(await rappel(J10)).toBe(false);
    expect(h.envois).toHaveLength(0);
  });

  it("accusé et fin de réservation : jamais repris", async () => {
    for (const jobId of ["apporteur-declaration-accuse-p1", "apporteur-reservation-terminee-p1"]) {
      h.journal.push({ jobId, status: "cancelled", error: "Retenu à l'envoi : x" });
    }
    expect(await envoyerAccuseDeclaration("p1")).toBe(false);
    h.statut = "terminee";
    expect(await envoyerFinReservation("p1", new Date("2027-01-25T06:00:00Z"))).toBe(false);
    expect(h.envois).toHaveLength(0);
  });

  it("`dejaEnvoye` est inchangé : « annulé » compte, « échec » non", async () => {
    h.journal.push({ jobId: "a", status: "cancelled", error: "Retenu à l'envoi : x" });
    h.journal.push({ jobId: "b", status: "failed", error: null });
    expect(await dejaEnvoye("a")).toBe(true);
    expect(await dejaEnvoye("b")).toBe(false);
  });
});
