/** Sources de la déduction : ordre garantie → mission → session → rien ; Prisma injecté, jamais d'écriture. */
import { describe, expect, it, vi } from "vitest";

const captureException = vi.hoisted(() => vi.fn());
vi.mock("@sentry/nextjs", () => ({ captureException }));
import { JOURNEE_IA_TIER } from "@/content/pricing";
import { journeesDuClient, prixLigneJourneeIaCents, type DbSources } from "./sources";

type Garantie = Partial<{
  prixHtCents: number;
  dateJournee: Date;
  rapportRemisLe: Date | null;
  demandeRecueLe: Date | null;
  decision: string | null;
  decisionLe: Date | null;
  virementLe: Date | null;
}>;

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const PRIX = Math.round((JOURNEE_IA_TIER.priceFlat ?? 0) * 100);

function base(opts: {
  garanties?: Garantie[];
  missions?: Array<{ statut: string; dateDebut: Date }>;
  sessions?: Array<{ statut: string; dateDebut: Date }>;
  deduite?: { devisId: string; devis: { numero: string } } | null;
  client?: { siren: string | null } | null;
  lignes?: unknown;
  montantTotalHtCents?: number;
}) {
  const ecritures = vi.fn();
  const garanties = (opts.garanties ?? []).map((g) => ({
    prixHtCents: PRIX,
    dateJournee: jour("2026-11-14"),
    rapportRemisLe: null,
    demandeRecueLe: null,
    decision: null,
    decisionLe: null,
    virementLe: null,
    ...g,
  }));
  const db = {
    client: {
      findUnique: vi
        .fn()
        .mockResolvedValue(opts.client === undefined ? { siren: null } : opts.client),
      findMany: vi.fn().mockResolvedValue([{ id: "c1" }, { id: "c2" }]),
    },
    devis: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "j1",
          numero: "AXI-DEV-2026-041",
          lignes: opts.lignes ?? [
            { designation: "Journée IA", quantite: 1, prixUnitaireHtCents: PRIX },
          ],
          montantTotalHtCents: opts.montantTotalHtCents ?? 0,
          garantiesJourneeIa: garanties,
          deductionsDeLaJournee: opts.deduite ? [opts.deduite] : [],
        },
      ]),
      create: ecritures,
      update: ecritures,
    },
    auditMission: {
      findMany: vi
        .fn()
        .mockResolvedValue((opts.missions ?? []).map((m) => ({ devisId: "j1", ...m }))),
    },
    trainingSession: {
      findMany: vi
        .fn()
        .mockResolvedValue((opts.sessions ?? []).map((s) => ({ devisId: "j1", ...s }))),
    },
  };
  return { db: db as unknown as DbSources, mocks: db, ecritures };
}

const AUJOURDHUI = "2026-12-09";

describe("journeesDuClient : ordre des sources de la date", () => {
  it("1. la garantie (date validée par un humain) passe avant la mission", async () => {
    const { db } = base({
      garanties: [{ dateJournee: jour("2026-11-14") }],
      missions: [{ statut: "realisee", dateDebut: new Date("2026-11-10T08:00:00Z") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ dateJournee: "2026-11-14", origineDate: "garantie", realisee: true });
  });

  it("2. sans garantie : la mission réalisée, en jour de Paris", async () => {
    // 23 h 30 UTC le 13/11 = 00 h 30 à Paris le 14/11.
    const { db } = base({
      missions: [{ statut: "realisee", dateDebut: new Date("2026-11-13T23:30:00Z") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ dateJournee: "2026-11-14", origineDate: "mission" });
  });

  it("3. sans garantie ni mission : la session réalisée", async () => {
    const { db } = base({
      sessions: [{ statut: "realisee", dateDebut: new Date("2026-11-20T08:00:00Z") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ dateJournee: "2026-11-20", origineDate: "session" });
  });

  it("4. aucune source : date inconnue, à saisir à la main (la journée reste trouvée)", async () => {
    const { db } = base({});
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ dateJournee: null, origineDate: null, realisee: true });
  });

  it.each(["planifiee", "en_cours", "reportee", "annulee"])(
    "une mission %s ne compte pas : journée non tenue",
    async (statut) => {
      const { db } = base({ missions: [{ statut, dateDebut: new Date("2026-11-14T08:00:00Z") }] });
      const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
      expect(j).toMatchObject({ dateJournee: null, realisee: false });
    },
  );
});

describe("journeesDuClient : garantie, déduction acquise, prix", () => {
  it("décision « remboursement » : remboursée", async () => {
    const { db } = base({
      garanties: [{ decision: "remboursement", decisionLe: jour("2026-11-30") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j?.remboursee).toBe(true);
  });
  it("demande reçue sans réponse après l'échéance : réputée acceptée, donc remboursée", async () => {
    const { db } = base({
      garanties: [{ rapportRemisLe: jour("2026-11-16"), demandeRecueLe: jour("2026-11-20") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j?.remboursee).toBe(true);
  });
  it("demande en cours dans le délai de réponse : proposée, avec avertissement", async () => {
    const { db } = base({
      garanties: [{ rapportRemisLe: jour("2026-11-25"), demandeRecueLe: jour("2026-12-05") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ remboursee: false, garantieEnCours: true });
  });
  it("décision « avoir » : proposée, avec avertissement (question 2 à Williams)", async () => {
    const { db } = base({ garanties: [{ decision: "avoir", decisionLe: jour("2026-11-30") }] });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ remboursee: false, decisionAvoir: true });
  });
  it("déduction déjà acquise par un autre devis", async () => {
    const { db } = base({ deduite: { devisId: "p9", devis: { numero: "AXI-DEV-2026-050" } } });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j?.dejaDeduite).toEqual({ devisId: "p9", numero: "AXI-DEV-2026-050" });
  });
  it("prix : la ligne facturée, pas le catalogue ; repli sur la garantie ; sinon nul", async () => {
    const a = base({
      lignes: [{ designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 123_400 }],
    });
    expect((await journeesDuClient("c1", AUJOURDHUI, a.db))[0]?.prixHtCents).toBe(123_400);
    const b = base({
      lignes: [{ designation: "Autre", quantite: 1, prixUnitaireHtCents: 1 }],
      garanties: [{ prixHtCents: 99_000 }],
    });
    expect((await journeesDuClient("c1", AUJOURDHUI, b.db))[0]?.prixHtCents).toBe(99_000);
    const c = base({ lignes: [] });
    expect((await journeesDuClient("c1", AUJOURDHUI, c.db))[0]?.prixHtCents).toBeNull();
  });
  it("prixLigneJourneeIaCents : reconnaît le code du catalogue et ignore un prix nul", () => {
    expect(
      prixLigneJourneeIaCents([
        { designation: "x", quantite: 2, prixUnitaireHtCents: 500, offreCode: JOURNEE_IA_TIER.id },
      ]),
    ).toBe(1000);
    expect(
      prixLigneJourneeIaCents([{ designation: "Journée IA", quantite: 1, prixUnitaireHtCents: 0 }]),
    ).toBeNull();
    expect(prixLigneJourneeIaCents("n'importe quoi")).toBeNull();
  });
});

describe("journeesDuClient : le client", () => {
  it("SIREN valide : cherche aussi la seconde fiche de la même entreprise", async () => {
    const { db, mocks } = base({ client: { siren: "123456789" } });
    await journeesDuClient("c1", AUJOURDHUI, db);
    expect(mocks.client.findMany).toHaveBeenCalledWith({
      where: { siren: "123456789" },
      select: { id: true },
    });
    const arg = mocks.devis.findMany.mock.calls[0]?.[0] as {
      where: { clientId: { in: string[] } };
    };
    expect(arg.where.clientId.in.sort()).toEqual(["c1", "c2"]);
  });
  it("sans SIREN : clientId seul", async () => {
    const { db, mocks } = base({ client: { siren: null } });
    await journeesDuClient("c1", AUJOURDHUI, db);
    expect(mocks.client.findMany).not.toHaveBeenCalled();
    const arg = mocks.devis.findMany.mock.calls[0]?.[0] as {
      where: { clientId: { in: string[] } };
    };
    expect(arg.where.clientId.in).toEqual(["c1"]);
  });
  it("client inconnu ou base en échec : aucune journée, jamais d'exception", async () => {
    expect(await journeesDuClient("zz", AUJOURDHUI, base({ client: null }).db)).toEqual([]);
    const { db, mocks } = base({});
    mocks.devis.findMany.mockRejectedValueOnce(new Error("base injoignable"));
    expect(await journeesDuClient("c1", AUJOURDHUI, db)).toEqual([]);
  });
  it("lecture seule : aucune écriture", async () => {
    const { db, ecritures } = base({
      missions: [{ statut: "realisee", dateDebut: new Date("2026-11-14T08:00:00Z") }],
    });
    await journeesDuClient("c1", AUJOURDHUI, db);
    expect(ecritures).not.toHaveBeenCalled();
  });
});

describe("journeesDuClient : journée réellement tenue (plan § 2)", () => {
  it("garantie datée dans le futur, mission planifiée : pas réalisée", async () => {
    const { db } = base({
      garanties: [{ dateJournee: jour("2026-12-20") }],
      missions: [{ statut: "planifiee", dateDebut: new Date("2026-12-20T08:00:00Z") }],
    });
    const [j] = await journeesDuClient("c1", AUJOURDHUI, db);
    expect(j).toMatchObject({ dateJournee: "2026-12-20", realisee: false });
  });
  it("garantie passée mais mission annulée : pas réalisée", async () => {
    const { db } = base({
      garanties: [{ dateJournee: jour("2026-11-14") }],
      missions: [{ statut: "annulee", dateDebut: new Date("2026-11-14T08:00:00Z") }],
    });
    expect((await journeesDuClient("c1", AUJOURDHUI, db))[0]?.realisee).toBe(false);
  });
  it("garantie passée et mission réalisée : réalisée", async () => {
    const { db } = base({
      garanties: [{ dateJournee: jour("2026-11-14") }],
      missions: [{ statut: "realisee", dateDebut: new Date("2026-11-14T08:00:00Z") }],
    });
    expect((await journeesDuClient("c1", AUJOURDHUI, db))[0]?.realisee).toBe(true);
  });
  it("garantie seule, date passée : réalisée ; date future : non", async () => {
    const passee = base({ garanties: [{ dateJournee: jour("2026-11-14") }] });
    expect((await journeesDuClient("c1", AUJOURDHUI, passee.db))[0]?.realisee).toBe(true);
    const future = base({ garanties: [{ dateJournee: jour("2026-12-20") }] });
    expect((await journeesDuClient("c1", AUJOURDHUI, future.db))[0]?.realisee).toBe(false);
  });
});

describe("journeesDuClient : prix net et erreurs", () => {
  it("une remise sur le devis de la journée est retirée du prix déductible", async () => {
    const { db } = base({ montantTotalHtCents: PRIX - 50_000 });
    expect((await journeesDuClient("c1", AUJOURDHUI, db))[0]?.prixHtCents).toBe(PRIX - 50_000);
  });
  it("une erreur de lecture rend [] mais laisse une trace Sentry", async () => {
    captureException.mockClear();
    const { db, mocks } = base({});
    mocks.devis.findMany.mockRejectedValueOnce(new Error("base indisponible"));
    expect(await journeesDuClient("c1", AUJOURDHUI, db)).toEqual([]);
    expect(captureException).toHaveBeenCalledTimes(1);
  });
});
