// @vitest-environment node
/** Contrôle des droits REFAIT dans chaque action serveur, et ce que chacune écrit. Données fictives. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role?: string } },
  updateMany: vi.fn(),
  findMany: vi.fn(),
  createMany: vi.fn(),
  verrou: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: async () => m.session }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    emailNonRange: { updateMany: m.updateMany, findMany: m.findMany },
    activityLog: { createMany: m.createMany },
    $queryRaw: m.verrou,
  };
  return { prisma: { ...tx, $transaction: (f: (t: typeof tx) => unknown) => f(tx) } };
});

import { REMETTRE_A_TRAITER, ROUVRIR } from "../categories";
import { ADRESSE_EFFACEE } from "../valeurs";
import { marquerTraitesAction, remettreATraiterAction, rouvrirAction } from "../actions";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";
const MOI = "99999999-9999-4999-8999-999999999999";
const ACTIONS = [
  ["traité", () => marquerTraitesAction([ID])],
  ["rouvrir", () => rouvrirAction(ID)],
  ["remettre à traiter", () => remettreATraiterAction(ID)],
] as const;
const connecte = (role: string) => (m.session = { user: { id: MOI, role } });

beforeEach(() => {
  vi.clearAllMocks();
  m.session = null;
  m.findMany.mockResolvedValue([{ id: ID, dossier: "reception" }]);
  m.updateMany.mockResolvedValue({ count: 1 });
});

describe.each(ACTIONS)("action « %s »", (_nom, appeler) => {
  it.each(["reader", "editor", "inconnu"])("refuse le rôle %s sans toucher la base", async (r) => {
    connecte(r);
    expect(await appeler()).toMatchObject({ ok: false });
    expect(m.findMany).not.toHaveBeenCalled();
    expect(m.updateMany).not.toHaveBeenCalled();
  });
  it("refuse sans session", async () => {
    expect(await appeler()).toMatchObject({ ok: false });
    expect(m.updateMany).not.toHaveBeenCalled();
  });
  it("la secrétaire ne peut pas atteindre la catégorie réservée ; l'administrateur oui", async () => {
    connecte("secretaire");
    await appeler();
    for (const appel of [m.findMany.mock.calls[0], m.updateMany.mock.calls[0]]) {
      expect(appel?.[0].where.categorie.in).not.toContain("dpo-handicap");
      expect(appel?.[0].where.ecarteLe).toBeNull();
    }
    vi.clearAllMocks();
    connecte("admin");
    await appeler();
    expect(m.updateMany.mock.calls[0]?.[0].where).not.toHaveProperty("categorie");
  });
  it("verrouille les lignes, triées, AVANT de les lire", async () => {
    connecte("admin");
    await appeler();
    const [sql, ids] = m.verrou.mock.calls[0]!;
    expect((sql as string[]).join("?")).toMatch(/ORDER BY id FOR UPDATE/);
    expect(ids).toEqual([ID]);
    expect(m.verrou.mock.invocationCallOrder[0]!).toBeLessThan(
      m.findMany.mock.invocationCallOrder[0]!,
    );
  });
  it("trace le geste, sans aucun texte du message", async () => {
    connecte("secretaire");
    expect(await appeler()).toMatchObject({ ok: true, nombre: 1 });
    const { data } = m.createMany.mock.calls[0]![0];
    expect(data).toEqual([
      expect.objectContaining({ adminUserId: MOI, targetType: "EmailNonRange", targetId: ID }),
    ]);
    expect(Object.keys(data[0]).sort()).toEqual([
      "action",
      "adminUserId",
      "targetId",
      "targetType",
    ]);
  });
  it("message déjà changé ou réservé : rien d'écrit, aucune précision donnée", async () => {
    connecte("secretaire");
    m.findMany.mockResolvedValue([]);
    const r = await appeler();
    expect(r).toMatchObject({ ok: false });
    expect(JSON.stringify(r)).not.toMatch(/dpo|handicap/i);
    expect(m.updateMany).not.toHaveBeenCalled();
    expect(m.createMany).not.toHaveBeenCalled();
  });
  it("erreur de base : le dit, et n'annonce rien de fait", async () => {
    connecte("admin");
    m.updateMany.mockRejectedValue(new Error("panne"));
    expect(await appeler()).toMatchObject({ ok: false });
  });
});

describe("ce que chaque geste écrit", () => {
  beforeEach(() => connecte("admin"));

  it("traité : date et auteur, seulement sur les lignes encore ouvertes", async () => {
    m.findMany.mockResolvedValue([
      { id: ID, dossier: "reception" },
      { id: ID2, dossier: "reception" },
    ]);
    m.updateMany.mockResolvedValue({ count: 2 });
    expect(await marquerTraitesAction([ID, ID2, ID])).toMatchObject({ ok: true, nombre: 2 });
    const { where, data } = m.updateMany.mock.calls[0]![0];
    expect(where).toMatchObject({ id: { in: [ID, ID2] }, traiteLe: null, rangeLe: null });
    expect(data).toEqual({ traiteLe: expect.any(Date), traitePar: MOI });
  });
  it("rouvrir : la reprise à la main du relevé, pour qu'il ne range plus jamais le message", async () => {
    await rouvrirAction(ID);
    expect(m.updateMany.mock.calls[0]![0].where).toMatchObject({ traiteLe: { not: null } });
    expect(m.updateMany.mock.calls[0]![0].data).toEqual(ROUVRIR);
  });
  it("remettre à traiter : quel que soit le motif du rangement", async () => {
    await remettreATraiterAction(ID);
    const { where, data } = m.updateMany.mock.calls[0]![0];
    expect(where).toMatchObject({ rangeLe: { not: null }, traiteLe: null });
    expect(JSON.stringify(where)).not.toContain("rangeMotif");
    expect(data).toEqual(REMETTRE_A_TRAITER);
  });
  it.each([
    ["reception", "À traiter"],
    ["spam", "Spam à vérifier"],
  ])("un message de « %s » repris : le résultat nomme l'onglet « %s »", async (dossier, onglet) => {
    m.findMany.mockResolvedValue([{ id: ID, dossier }]);
    for (const r of [await rouvrirAction(ID), await remettreATraiterAction(ID)]) {
      expect(r).toMatchObject({ ok: true, message: expect.stringContaining(`« ${onglet} »`) });
    }
  });
  it("identifiants invalides, liste vide ou trop longue : refusés avant la base", async () => {
    for (const ids of [
      [],
      ["x"],
      Array.from({ length: 51 }, () => ID).map((_, i) => ID.slice(0, -2) + String(10 + i)),
    ]) {
      expect(await marquerTraitesAction(ids)).toMatchObject({ ok: false });
    }
    expect(await rouvrirAction("x")).toMatchObject({ ok: false });
    expect(await marquerTraitesAction(null as unknown as string[])).toMatchObject({ ok: false });
    expect(m.findMany).not.toHaveBeenCalled();
  });
});

describe("« Traité » sur une demande masquée par un effacement", () => {
  beforeEach(() => connecte("admin"));
  const vidages = () =>
    m.updateMany.mock.calls.filter(([a]) => "internetMessageId" in a.data).map(([a]) => a);

  it("vide l'identifiant du message des seules lignes masquées", async () => {
    m.findMany.mockResolvedValue([
      { id: ID, dossier: "reception", adresseChiffree: ADRESSE_EFFACEE },
      { id: ID2, dossier: "reception", adresseChiffree: "camille@exemple-fictif.fr" },
    ]);
    await marquerTraitesAction([ID, ID2]);
    expect(vidages()).toEqual([{ where: { id: { in: [ID] } }, data: { internetMessageId: null } }]);
  });

  it("aucune ligne masquée, ou autre geste : l'identifiant reste", async () => {
    await marquerTraitesAction([ID]);
    m.findMany.mockResolvedValue([
      { id: ID, dossier: "reception", adresseChiffree: ADRESSE_EFFACEE },
    ]);
    await rouvrirAction(ID);
    await remettreATraiterAction(ID);
    expect(vidages()).toEqual([]);
  });
});
