/** Plan 2027 : droits super_admin côté serveur, refus hors bornes sans écriture, journalisation, essai. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  superAdmin: vi.fn(),
  persist: vi.fn(),
  lire: vi.fn(),
  killSwitch: vi.fn(),
  jobFind: vi.fn(),
  jobFindMany: vi.fn(),
  jobCreate: vi.fn(),
  jobUpdate: vi.fn(),
  jobDeleteMany: vi.fn(),
  budget: vi.fn(),
  publies: vi.fn(),
  enFile: vi.fn(),
  add: vi.fn(),
  jobUpdateMany: vi.fn(),
  getJob: vi.fn(),
  count: vi.fn(),
  upsert: vi.fn(),
}));

vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@b.c", role: "admin" }),
  requireSuperAdminWriteRateLimited: m.superAdmin,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: {
      findUnique: m.jobFind,
      findMany: m.jobFindMany,
      create: m.jobCreate,
      update: m.jobUpdate,
      deleteMany: m.jobDeleteMany,
      updateMany: m.jobUpdateMany,
      count: m.count,
    },
    contentGenConfig: { upsert: m.upsert, findUnique: vi.fn(async () => null) },
  },
}));
vi.mock("@/server/content-gen/config-store", () => ({
  persistContentGenConfig: m.persist,
  readContentGenConfigDirect: m.lire,
  readKillSwitchFailSafe: m.killSwitch,
}));
vi.mock("@/server/content-gen/plan-365/plan-365-io", () => ({ lireBudgetPlan365: m.budget }));
vi.mock("@/server/content-gen/plan-365/controle-doublon-io", () => ({
  lireArticlesPublies: m.publies,
  lireContenusEnFile: m.enFile,
}));
vi.mock("bullmq", () => ({ Queue: vi.fn(() => ({ add: m.add, getJob: m.getJob })) }));

import {
  changerChaineAction,
  changerInterrupteurPlan2027Action,
  changerPlafondsPlan2027Action,
  genererArticleTest2027Action,
} from "../plan-2027-console";
import {
  choisirSujetArticleTest2027,
  genererArticleTest2027,
  lireEcranPlan2027,
} from "@/server/content-gen/plan-365/reglages-console-io";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";

const PRIORITAIRES = PLAN_COMPLET.filter((s) => s.prioritaire === true);
const PREMIER = PRIORITAIRES[0]!.id;
const SECOND = PRIORITAIRES[1]!.id;

const SA = { userId: "u1", email: "sa@example.test", role: "super_admin" };

function form(o: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
}
const OK = { parJour: "5", generation: "20", budgetUsd: "15" };

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.superAdmin.mockResolvedValue(SA);
  m.lire.mockResolvedValue(null);
  m.killSwitch.mockResolvedValue({ active: false });
  m.budget.mockResolvedValue("non_applicable");
  m.publies.mockResolvedValue([]);
  m.enFile.mockResolvedValue([]);
  m.jobFind.mockResolvedValue(null);
  m.jobFindMany.mockResolvedValue([]);
  m.jobCreate.mockResolvedValue({ id: "j1" });
  m.add.mockResolvedValue(undefined);
  m.getJob.mockResolvedValue(null);
  m.jobUpdateMany.mockResolvedValue({ count: 1 });
  m.count.mockResolvedValue(0);
  m.upsert.mockResolvedValue(undefined);
  process.env["REDIS_URL"] = "redis://localhost:6379";
});

describe("droits : super_admin vérifié côté serveur", () => {
  it("un non-super_admin est refusé sur les trois actions, sans aucune écriture", async () => {
    m.superAdmin.mockRejectedValue(new Error("forbidden"));
    const r1 = await changerInterrupteurPlan2027Action(null, form({ allume: "true" }));
    const r2 = await changerPlafondsPlan2027Action(null, form(OK));
    const r3 = await genererArticleTest2027Action(null);
    for (const r of [r1, r2, r3]) {
      expect(r.ok).toBe(false);
      expect(r.message).toMatch(/super administrateur/);
    }
    expect(m.persist).not.toHaveBeenCalled();
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
  it("sans session : refusé aussi", async () => {
    m.superAdmin.mockRejectedValue(new Error("unauthorized"));
    expect((await changerPlafondsPlan2027Action(null, form(OK))).ok).toBe(false);
    expect(m.persist).not.toHaveBeenCalled();
  });
});

describe("plafonds : hors bornes refusé, rien écrit", () => {
  it.each([
    ["parJour 21", { ...OK, parJour: "21" }],
    ["parJour 1000", { ...OK, parJour: "1000" }],
    ["parJour 0", { ...OK, parJour: "0" }],
    ["parJour vide", { ...OK, parJour: "" }],
    ["generation 1001", { ...OK, generation: "1001" }],
    ["generation 0", { ...OK, generation: "0" }],
    ["budget 1001", { ...OK, budgetUsd: "1001" }],
    ["budget 0", { ...OK, budgetUsd: "0" }],
    ["budget texte", { ...OK, budgetUsd: "beaucoup" }],
  ])("%s", async (_n, saisie) => {
    const r = await changerPlafondsPlan2027Action(null, form(saisie));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Rien n'a été enregistré/);
    expect(m.persist).not.toHaveBeenCalled();
  });

  it("une seule valeur mauvaise refuse l'ensemble, même si les deux autres sont valides", async () => {
    await changerPlafondsPlan2027Action(null, form({ ...OK, parJour: "25" }));
    expect(m.persist).not.toHaveBeenCalled();
  });

  it("valeurs valides : écrites telles quelles (20 accepté, jamais modifié)", async () => {
    const r = await changerPlafondsPlan2027Action(
      null,
      form({ parJour: "20", generation: "40", budgetUsd: "12.5" }),
    );
    expect(r.ok).toBe(true);
    const ecrit = Object.fromEntries(m.persist.mock.calls.map((c) => [c[0], c[1]]));
    expect((ecrit["plan_2027_reglages"] as { parJour: number }).parJour).toBe(20);
    expect(ecrit["daily_generation_cap"]).toEqual({ maxPerDay: 40 });
    expect(ecrit["generator_daily_budget_usd"]).toBe(12.5);
  });
});

describe("plafonds : seuls les champs modifiés sont écrits", () => {
  it("saisie égale à l'origine préremplie : aucune écriture de daily_generation_cap ni du budget", async () => {
    const r = await changerPlafondsPlan2027Action(
      null,
      form({
        ...OK,
        origineParJour: "5",
        origineGeneration: "20",
        origineBudgetUsd: "15",
      }),
    );
    expect(r.ok).toBe(true);
    const cles = m.persist.mock.calls.map((c) => c[0]);
    expect(cles).not.toContain("daily_generation_cap");
    expect(cles).not.toContain("generator_daily_budget_usd");
    expect(cles).not.toContain("plan_2027_reglages");
  });
  it("budget seul modifié : plan_2027_reglages garde parJour null", async () => {
    m.lire.mockImplementation(async (k: string) =>
      k === "plan_2027_reglages" ? { allume: false, parJour: null, journal: [] } : null,
    );
    await changerPlafondsPlan2027Action(
      null,
      form({
        ...OK,
        budgetUsd: "30",
        origineParJour: "5",
        origineGeneration: "20",
        origineBudgetUsd: "15",
      }),
    );
    const ecrit = m.persist.mock.calls.find((c) => c[0] === "plan_2027_reglages");
    expect(ecrit).toBeDefined();
    expect((ecrit![1] as { parJour: unknown }).parJour).toBeNull();
  });
  it("un seul champ modifié : seul celui-là est écrit", async () => {
    await changerPlafondsPlan2027Action(
      null,
      form({
        ...OK,
        generation: "10",
        origineParJour: "5",
        origineGeneration: "20",
        origineBudgetUsd: "15",
      }),
    );
    const cles = m.persist.mock.calls.map((c) => c[0]);
    expect(cles).toContain("daily_generation_cap");
    expect(cles).not.toContain("generator_daily_budget_usd");
  });
});

describe("interrupteur : journalisé (qui, quand)", () => {
  it("allumer écrit l'état, l'auteur et l'heure", async () => {
    const r = await changerInterrupteurPlan2027Action(null, form({ allume: "true" }));
    expect(r.ok).toBe(true);
    const [cle, valeur, par, , acteur] = m.persist.mock.calls[0]!;
    expect(cle).toBe("plan_2027_reglages");
    expect(par).toBe("u1");
    expect(acteur).toEqual({ userId: "u1", email: "sa@example.test" });
    const v = valeur as {
      allume: boolean;
      journal: Array<{ qui: string; quand: string; action: string }>;
    };
    expect(v.allume).toBe(true);
    expect(v.journal[0]).toMatchObject({ qui: "sa@example.test", action: "allume" });
    expect(Number.isNaN(Date.parse(v.journal[0]!.quand))).toBe(false);
  });
  it("valeur inconnue : refusée, rien écrit", async () => {
    expect((await changerInterrupteurPlan2027Action(null, form({ allume: "peut-être" }))).ok).toBe(
      false,
    );
    expect(m.persist).not.toHaveBeenCalled();
  });
});

describe("article test (premier titre prioritaire sans job)", () => {
  it("crée UN job brouillon marqué, par une clé DISTINCTE de celle du plan, sans rien publier", async () => {
    const r = await genererArticleTest2027Action(null);
    expect(r.ok).toBe(true);
    const data = (m.jobCreate.mock.calls[0]![0] as { data: Record<string, unknown> }).data;
    expect(data["idempotencyKey"]).toBe(`plan365-essai:v1:${PREMIER}`);
    // Hors du préfixe du plan : aucune place du jour du plan n'est consommée (constat 10).
    expect(String(data["idempotencyKey"]).startsWith("plan365:v1:")).toBe(false);
    expect(data["createdBy"]).toBe("plan-2027-essai");
    expect((data["inputPayload"] as Record<string, unknown>)["essaiPlan2027"]).toBe(true);
    expect(m.add).toHaveBeenCalledTimes(1);
  });
  it("refus si un test est déjà en cours", async () => {
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
        ? { id: "x", status: "running", createdBy: "plan-2027-essai" }
        : null,
    );
    const r = await genererArticleTest2027Action(null);
    expect(r).toMatchObject({ ok: false });
    expect(r.message).toMatch(/déjà en cours/);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
  it.each(["cancelled", "failed"])(
    "essai %s : relancé (même ligne remise en queued, jamais supprimée)",
    async (statut) => {
      m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
        a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
          ? { id: "x", status: statut, createdBy: "plan-2027-essai" }
          : null,
      );
      const r = await genererArticleTest2027Action(null);
      expect(r.ok).toBe(true);
      expect(m.jobDeleteMany).not.toHaveBeenCalled();
      expect(m.jobCreate).not.toHaveBeenCalled();
      expect(m.jobUpdateMany).toHaveBeenCalledTimes(1);
      expect(m.jobUpdateMany.mock.calls[0]![0]).toMatchObject({
        where: { id: "x" },
        data: { status: "queued", errorMessage: null },
      });
      expect(m.add).toHaveBeenCalledTimes(1);
    },
  );
  it("essai échoué + budget insuffisant : la ligne n'est pas touchée", async () => {
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
        ? { id: "x", status: "failed", createdBy: "plan-2027-essai" }
        : null,
    );
    m.budget.mockResolvedValue(null);
    expect((await genererArticleTest2027Action(null)).ok).toBe(false);
    expect(m.jobUpdateMany).not.toHaveBeenCalled();
    expect(m.jobDeleteMany).not.toHaveBeenCalled();
  });
  it("essai échoué + Redis absent : la ligne n'est pas touchée", async () => {
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
        ? { id: "x", status: "failed", createdBy: "plan-2027-essai" }
        : null,
    );
    expect((await genererArticleTest2027(null)).ok).toBe(false);
    expect(m.jobUpdateMany).not.toHaveBeenCalled();
  });
  it.each(["needs_review", "published", "running", "queued"])(
    "essai %s : jamais relancé",
    async (statut) => {
      m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
        a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
          ? { id: "x", status: statut, createdBy: "plan-2027-essai" }
          : null,
      );
      expect((await genererArticleTest2027Action(null)).ok).toBe(false);
      expect(m.jobDeleteMany).not.toHaveBeenCalled();
      expect(m.jobCreate).not.toHaveBeenCalled();
    },
  );
  it("refus si le titre a déjà un job", async () => {
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === `plan365-essai:v1:${PREMIER}`
        ? { id: "x", status: "needs_review", createdBy: "plan-2027-essai" }
        : null,
    );
    expect((await genererArticleTest2027Action(null)).ok).toBe(false);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
  it("refus si le titre est déjà dans le plan (clé du plan) : pas de doublon d'article", async () => {
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === `plan365:v1:${PREMIER}` ? { id: "p", status: "queued" } : null,
    );
    const r = await genererArticleTest2027Action(null);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/déjà dans le plan/);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
  it("garde-fous : arrêt d'urgence, budget illisible, file absente", async () => {
    m.killSwitch.mockResolvedValue({ active: true });
    expect((await genererArticleTest2027Action(null)).ok).toBe(false);
    m.killSwitch.mockResolvedValue({ active: false });
    m.budget.mockResolvedValue(null);
    expect((await genererArticleTest2027Action(null)).ok).toBe(false);
    m.budget.mockResolvedValue("non_applicable");
    expect((await genererArticleTest2027(null)).ok).toBe(false);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
});

describe("choix du sujet de l'article test", () => {
  const cles = (a: unknown) =>
    (a as { where: { idempotencyKey: { in?: string[] } } }).where.idempotencyKey.in;
  it("C492 déjà publié (job du plan) : un sujet encore sans job est choisi, jamais C492", async () => {
    m.jobFindMany.mockImplementation(async (a: { where: { idempotencyKey: { in?: string[] } } }) =>
      a.where.idempotencyKey.in
        ? [{ idempotencyKey: "plan365:v1:C492" }, { idempotencyKey: `plan365:v1:${PREMIER}` }]
        : [],
    );
    const r = await choisirSujetArticleTest2027();
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.sujet.id).toBe(SECOND);
    expect(r.ok && r.sujet.id).not.toBe("C492");
  });
  it("une seule requête sur les clés du plan", async () => {
    await choisirSujetArticleTest2027();
    const avecIn = m.jobFindMany.mock.calls.filter((c) => cles(c[0]) !== undefined);
    expect(avecIn).toHaveLength(1);
  });
  it("un essai existant : son sujet est repris, même si un autre titre est libre", async () => {
    m.jobFindMany.mockImplementation(async (a: { where: { idempotencyKey: { in?: string[] } } }) =>
      a.where.idempotencyKey.in ? [] : [{ idempotencyKey: "plan365-essai:v1:C711" }],
    );
    const r = await choisirSujetArticleTest2027();
    expect(r.ok && r.sujet.id).toBe("C711");
  });
  it("essai existant en cours : le refus « déjà en cours » s'applique sur ce même sujet", async () => {
    m.jobFindMany.mockImplementation(async (a: { where: { idempotencyKey: { in?: string[] } } }) =>
      a.where.idempotencyKey.in ? [] : [{ idempotencyKey: "plan365-essai:v1:C711" }],
    );
    m.jobFind.mockImplementation(async (a: { where: { idempotencyKey: string } }) =>
      a.where.idempotencyKey === "plan365-essai:v1:C711"
        ? { id: "x", status: "running", createdBy: "plan-2027-essai" }
        : null,
    );
    const r = await genererArticleTest2027Action(null);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/déjà en cours/);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
  it("aucun candidat : refus avec un message clair, rien créé", async () => {
    m.jobFindMany.mockImplementation(async (a: { where: { idempotencyKey: { in?: string[] } } }) =>
      a.where.idempotencyKey.in
        ? a.where.idempotencyKey.in.map((k) => ({ idempotencyKey: k }))
        : [],
    );
    const r = await genererArticleTest2027Action(null);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Aucun titre prioritaire sans job/);
    expect(m.jobCreate).not.toHaveBeenCalled();
  });
});

describe("chaîne éditoriale écrite depuis la console (constat 2)", () => {
  it("allumer : écrit `chaine_editoriale` en gardant sujetsParJour, et journalise", async () => {
    m.lire.mockImplementation(async (cle: string) =>
      cle === "chaine_editoriale"
        ? { actif: false, sujetsParJour: 3, contenusApiParJour: 4 }
        : null,
    );
    const r = await changerChaineAction(null, form({ actif: "true" }));
    expect(r.ok).toBe(true);
    const ecrit = Object.fromEntries(m.persist.mock.calls.map((c) => [c[0], c[1]]));
    expect(ecrit["chaine_editoriale"]).toEqual({
      actif: true,
      sujetsParJour: 3,
      contenusApiParJour: 4,
    });
    const j = (ecrit["plan_2027_reglages"] as { journal: Array<{ action: string }> }).journal;
    expect(j[0]).toMatchObject({ action: "chaine" });
  });
  it("contenusApiParJour : écrit tel quel (0 accepté), sujetsParJour intact", async () => {
    m.lire.mockResolvedValue(null);
    const r = await changerChaineAction(null, form({ contenusApiParJour: "0" }));
    expect(r.ok).toBe(true);
    const ecrit = Object.fromEntries(m.persist.mock.calls.map((c) => [c[0], c[1]]));
    expect(ecrit["chaine_editoriale"]).toEqual({
      actif: false,
      sujetsParJour: 3,
      contenusApiParJour: 0,
    });
  });
  it.each(["21", "-1", "abc", "2.5", ""])(
    "contenusApiParJour %j hors bornes : REFUSÉ, rien écrit",
    async (v) => {
      const r = await changerChaineAction(null, form({ contenusApiParJour: v }));
      expect(r.ok).toBe(false);
      expect(m.persist).not.toHaveBeenCalled();
    },
  );
  it("valeur d'interrupteur inconnue : refusée, rien écrit", async () => {
    expect((await changerChaineAction(null, form({ actif: "oui" }))).ok).toBe(false);
    expect(m.persist).not.toHaveBeenCalled();
  });
  it("réservé au super administrateur", async () => {
    m.superAdmin.mockRejectedValue(new Error("forbidden"));
    expect((await changerChaineAction(null, form({ actif: "true" }))).ok).toBe(false);
    expect(m.persist).not.toHaveBeenCalled();
  });
});

describe("écran : drapeaux du worker lus par instantané (B2) et plafond de la porte (B3)", () => {
  const MAINTENANT = new Date("2026-12-18T10:00:00Z");
  const instantane = (ecart: number, drapeaux: Record<string, string>) => ({
    ecritLe: new Date(MAINTENANT.getTime() - ecart).toISOString(),
    drapeaux,
  });
  const ALLUME = {
    CONTENT_PLAN_365: "true",
    CONTENT_PLAN_365_PUBLICATION_AUTO: "true",
    CONTENT_CHAINE_EDITORIALE: "true",
    CONTENT_CHAINE_ROLE_STRATEG: "true",
    CONTENT_CHAINE_ROLE_COLLECTEUR: "true",
    CONTENT_CHAINE_ROLE_REDACTEUR: "true",
    CONTENT_CHAINE_ROLE_EXPERT: "true",
    CONTENT_CHAINE_ROLE_VERIFICATEUR: "true",
    CONTENT_CHAINE_ROLE_EDITEUR: "true",
  };
  function base(cles: Record<string, unknown>): void {
    m.lire.mockImplementation(async (k: string, d: unknown) =>
      k in cles ? cles[k] : k === "policies" ? {} : d === undefined ? null : d,
    );
  }
  it("site vide + instantané allumé : écran allumé, voie chaîne", async () => {
    base({
      plan_2027_reglages: { allume: true, parJour: null, journal: [] },
      chaine_editoriale: { actif: true, sujetsParJour: 5 },
      plan_2027_drapeaux_worker: instantane(60_000, ALLUME),
    });
    const e = await lireEcranPlan2027({}, MAINTENANT);
    expect(e.etat.allume).toBe(true);
    expect(e.voie.voie).toBe("chaine");
    expect(e.lectureSeule.publicationAutoAllumee).toBe(true);
  });
  it("instantané absent : serveur inconnu, jamais « éteint »", async () => {
    base({ plan_2027_reglages: { allume: true, parJour: null, journal: [] } });
    const e = await lireEcranPlan2027({ CONTENT_PLAN_365: "true" }, MAINTENANT);
    expect(e.serveur.connu).toBe(false);
    expect(e.etat).toMatchObject({ allume: false, raison: "serveur_inconnu" });
  });
  it("instantané trop vieux : serveur inconnu", async () => {
    base({ plan_2027_drapeaux_worker: instantane(3 * 3_600_000, ALLUME) });
    const e = await lireEcranPlan2027({}, MAINTENANT);
    expect(e.etat).toMatchObject({ raison: "serveur_inconnu" });
  });
  it("plafond de sécurité 10 : l'écran annonce 10 (et non 3), publication auto allumée", async () => {
    base({
      plan_2027_drapeaux_worker: instantane(1000, ALLUME),
      porte_plafond_securite: { plafondJour: 10 },
      daily_generation_cap: { maxPerDay: 50 },
      MAX_PUBLISH_PER_DAY: 50,
      policies: { publicationSansRelectureAutorisee: true },
    });
    const e = await lireEcranPlan2027({ CONTENT_PORTE_QUALITE: "true" }, MAINTENANT);
    const pub = e.plafondEffectif.limites.find((l) => l.nom.startsWith("Publication par jour"));
    expect(pub?.valeur).toBe(10);
  });
  it("budget par jour : 8 $ par contenu si la vérification finale est allumée sur le worker, sinon 3 $", async () => {
    const places = async (valeur: string) => {
      base({
        plan_2027_reglages: { allume: true, parJour: null, journal: [] },
        chaine_editoriale: { actif: true, sujetsParJour: 5 },
        generator_daily_budget_usd: 30,
        plan_2027_drapeaux_worker: instantane(1000, {
          ...ALLUME,
          CONTENU_PLAFOND_VERIFICATION_V1: valeur,
        }),
      });
      const e = await lireEcranPlan2027({}, MAINTENANT);
      return e.plafondEffectif.limites.find((l) => l.nom === "Budget par jour")?.valeur;
    };
    expect(await places("true")).toBe(3);
    expect(await places("false")).toBe(9);
  });
  it("publication auto éteinte : l'écran la dit éteinte", async () => {
    base({
      plan_2027_drapeaux_worker: instantane(1000, {
        ...ALLUME,
        CONTENT_PLAN_365_PUBLICATION_AUTO: "false",
      }),
    });
    const e = await lireEcranPlan2027({}, MAINTENANT);
    expect(e.lectureSeule.publicationAutoAllumee).toBe(false);
  });
});
