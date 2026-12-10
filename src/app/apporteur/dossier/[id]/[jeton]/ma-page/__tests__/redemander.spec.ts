/**
 * @vitest-environment node
 */
// RED-3 : « Redemander une mise en forme » dans « Ma page web ». Limites tenues côté serveur.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  dossier: vi.fn(),
  demandable: vi.fn(),
  v2: vi.fn(),
  demander: vi.fn(),
  membre: { findUnique: vi.fn() },
  ameli: { count: vi.fn(), findFirst: vi.fn() },
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: m.demandable,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({ maPageV2Active: m.v2 }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMember: m.membre, teamPageAmelioration: m.ameli },
}));
vi.mock("@/server/equipe/textes/demander", () => ({ demanderAmelioration: m.demander }));

import { redemanderAmeliorationAction } from "../actions-amelioration";

const ID = "33333333-3333-4333-8333-333333333333";
const base = `/apporteur/dossier/${ID}/jeton/ma-page`;

function form(): FormData {
  const fd = new FormData();
  fd.set("id", ID);
  fd.set("jeton", "jeton");
  return fd;
}
async function cible(): Promise<string> {
  try {
    await redemanderAmeliorationAction(form());
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: false });
  m.demandable.mockResolvedValue(true);
  m.v2.mockResolvedValue(true);
  m.membre.findUnique.mockResolvedValue({ id: "f1", status: "en_apercu" });
  m.ameli.count.mockResolvedValue(0);
  m.ameli.findFirst.mockResolvedValue(null);
  m.demander.mockResolvedValue({ ok: true, id: "a1" });
});

describe("redemanderAmeliorationAction", () => {
  it("demande : origine redemande_ma_page, demandePar « personne »", async () => {
    const r = await cible();
    expect(m.demander).toHaveBeenCalledWith({
      memberId: "f1",
      origine: "redemande_ma_page",
      demandePar: "personne",
    });
    expect(r).toBe(`${base}?amelioration=lancee`);
  });

  it("quatrième demande du mois refusée", async () => {
    m.ameli.count.mockResolvedValue(3);
    expect(await cible()).toBe(`${base}?amelioration=limite`);
    expect(m.demander).not.toHaveBeenCalled();
    const where = m.ameli.count.mock.calls[0]![0].where;
    expect(where.origineDemande).toBe("redemande_ma_page");
    expect(where.creeLe.gte).toBeInstanceOf(Date);
  });

  it("deux demandes à 5 minutes : refus", async () => {
    m.ameli.findFirst.mockResolvedValue({ creeLe: new Date(Date.now() - 5 * 60_000) });
    expect(await cible()).toBe(`${base}?amelioration=attente`);
    expect(m.demander).not.toHaveBeenCalled();
  });

  it.each(["a_valider", "publie", "brouillon"])("fiche %s : refus", async (status) => {
    m.membre.findUnique.mockResolvedValue({ id: "f1", status });
    expect(await cible()).toBe(base);
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("lien faux : page neutre existante, rien n'est lu ni écrit", async () => {
    m.dossier.mockResolvedValue(null);
    expect(await cible()).toBe(base);
    expect(m.membre.findUnique).not.toHaveBeenCalled();
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("interrupteur éteint côté demande : message « eteinte », sans erreur", async () => {
    m.demander.mockResolvedValue({ ok: false, motif: "eteint" });
    expect(await cible()).toBe(`${base}?amelioration=eteinte`);
  });
});
