// @vitest-environment node
// Lot 5-D3 : les droits du calendrier en console, et sa ligne de journal.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin" as string | undefined,
  trace: vi.fn(),
  fait: vi.fn(),
  demande: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a", role: h.role } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: h.trace } } }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(url);
  },
}));
vi.mock("../challenge-import", () => ({
  TAILLE_MAX_CALENDRIER: 1000,
  importerCalendrier: async () => (h.fait("importer"), { ok: true, lignes: [] }),
  simulerImportCalendrier: async () => (h.fait("simuler"), { ok: true, lignes: [] }),
}));
vi.mock("../challenge-duplication", () => ({
  dupliquerAnnee: async () => (h.fait("annee"), []),
  dupliquerChallenge: async () => (h.fait("un"), []),
  exporterCalendrier: async () => (h.fait("exporter"), "{}"),
}));
vi.mock("../challenge-publication-programmee", () => ({
  programmerPublication: async (d: unknown) => (h.fait("programmer"), h.demande(d), { ok: true }),
  annulerProgrammation: async () => (h.fait("annuler"), { ok: true }),
}));

import * as A from "../actions-calendrier-console";

const ID = "00000000-0000-4000-8000-000000000001";
const formulaire = (v: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, x] of Object.entries(v)) fd.set(k, x);
  return fd;
};
const VIDE = { message: null };
const tout = async () => {
  const fd = formulaire({ geste: "importer" });
  fd.set("fichier", new File(["{}"], "c.json"));
  await A.importerCalendrierAction({ etat: "initial" }, fd);
  await A.exporterCalendrierAction();
  await A.dupliquerCalendrierAction({ etat: "initial" }, formulaire({ id: ID, mois: "1" }));
  await A.programmerPublicationAction(VIDE, formulaire({ id: ID, oui: "oui" })).catch(() => {});
  await A.annulerProgrammationAction(formulaire({ id: ID })).catch(() => {});
  return h.fait.mock.calls.map((c) => c[0]);
};

describe("calendrier : droits", () => {
  beforeEach(() => {
    h.fait.mockReset();
    h.trace.mockReset();
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
  });

  it.each(["responsable_qualite", "secretaire", "editor", "reader", undefined])(
    "%s : aucun geste",
    async (role) => {
      h.role = role;
      expect(await tout()).toEqual([]);
    },
  );
  it("administrateur : les brouillons seulement ; super administrateur : tout", async () => {
    h.role = "admin";
    expect(await tout()).toEqual(["importer", "exporter", "un"]);
    h.fait.mockReset();
    h.role = "super_admin";
    expect(await tout()).toEqual(["importer", "exporter", "un", "programmer", "annuler"]);
  });
  it("réglage éteint : rien ne se programme ; sans la case non plus", async () => {
    h.role = "super_admin";
    const oui = formulaire({ id: ID, oui: "oui" });
    expect((await A.programmerPublicationAction(VIDE, formulaire({ id: ID }))).message).toContain(
      "accord",
    );
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "TRUE");
    expect((await A.programmerPublicationAction(VIDE, oui)).message).toContain("éteint");
    expect(h.fait).not.toHaveBeenCalled();
  });
  it("🔴 le journal ne reçoit jamais une cible qui n'est pas un UUID", async () => {
    h.role = "admin";
    await tout();
    expect(h.trace).toHaveBeenCalledTimes(2);
    for (const [a] of h.trace.mock.calls) expect(a.data.targetId).toBeUndefined();
  });
});

describe("programmer « et l'annoncer le 20 »", () => {
  beforeEach(() => {
    h.fait.mockReset();
    h.demande.mockReset();
    h.role = "super_admin";
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PUBLICATION_PROGRAMMEE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
  });
  const programmer = (plus: Record<string, string>) =>
    A.programmerPublicationAction(VIDE, formulaire({ id: ID, oui: "oui", ...plus }));

  it.each([
    [{ annoncer: "oui" }, true],
    [{}, false],
  ] as const)("case %o : annoncer = %s", async (plus, attendu) => {
    await programmer(plus).catch(() => {});
    expect(h.demande.mock.calls[0]![0]).toMatchObject({ annoncer: attendu });
  });

  it.each(["APPORTEUR_CHALLENGES_ANNONCE_ENABLED", "APPORTEUR_CHALLENGES_ESPACE_ENABLED"])(
    "%s éteint : la case cochée est refusée, rien n'est programmé",
    async (reglage) => {
      vi.stubEnv(reglage, "false");
      expect((await programmer({ annoncer: "oui" })).message).toContain("éteint");
      expect(h.fait).not.toHaveBeenCalled();
    },
  );
});
