// Console V10, actions groupées de la liste : deux gestes sans argent, administrateurs seulement,
// garde ligne par ligne, et l'action unitaire (qui journalise) appelée pour chaque ligne.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin" as string,
  dossiers: {} as Record<string, Record<string, unknown>>,
  classes: new Set<string>(),
  classer: vi.fn(async (_: { apporteurId: string; motif?: string }) => ({ ok: true })),
  remettre: vi.fn(async (_: { apporteurId: string }) => ({ ok: true })),
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: h.role } }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: { where: { id: string } }) => h.dossiers[where.id] ?? null,
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  MOTIF_MIN: 3,
  MOTIF_MAX: 500,
  retraitDe: async (id: string) => (h.classes.has(id) ? new Date() : null),
}));
vi.mock("@/features/apporteurs-reseau/actions-retrait", () => ({
  retirerDuReseauAction: h.classer,
  remettreDansLeReseauAction: h.remettre,
}));

import { ACTIONS_MASSE_INTERDITES } from "@/lib/admin/actions-masse";
import {
  GESTES_EN_MASSE,
  gesteDeLOnglet,
  lireRefus,
} from "@/components/admin/apporteurs/v10/masse-liste";

import { executerActionGroupee } from "../actions-masse";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const dossier = (statut: string, plus: Record<string, unknown> = {}) => ({
  statut,
  effaceLe: null,
  signeParApporteurAt: null,
  signeParSocieteAt: null,
  ...plus,
});

async function jouer(
  champs: Record<string, string>,
  ids: string[],
): Promise<URLSearchParams | null> {
  const fd = new FormData();
  for (const [k, v] of Object.entries({
    adminPrefix: "admin",
    onglet: "en_cours",
    motif: "Essai fictif",
    compris: "oui",
    ...champs,
  }))
    fd.set(k, v);
  for (const i of ids) fd.append("ids", i);
  try {
    await executerActionGroupee(fd);
    return null;
  } catch (err) {
    const m = /^REDIRECT [^?]+\?(.*)$/.exec((err as Error).message);
    if (!m) throw err;
    return new URLSearchParams(m[1]);
  }
}

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
  h.role = "admin";
  h.classes = new Set();
  h.classer.mockClear();
  h.remettre.mockClear();
  h.dossiers = {
    [id(1)]: dossier("dossier_en_cours"),
    [id(2)]: dossier("signe", { signeParSocieteAt: new Date() }),
    [id(3)]: dossier("a_completer", { signeParApporteurAt: new Date() }),
    [id(4)]: dossier("resilie"),
    [id(5)]: dossier("dossier_en_cours"),
    [id(6)]: dossier("dossier_en_cours", { effaceLe: new Date() }),
  };
});
afterEach(() => vi.unstubAllEnvs());

describe("actions groupées", () => {
  it("aucune action d'argent, de contrat, d'envoi ou d'effacement n'est proposée", () => {
    expect([...GESTES_EN_MASSE]).toEqual(["classer", "remettre"]);
    for (const g of GESTES_EN_MASSE)
      expect(ACTIONS_MASSE_INTERDITES as readonly string[]).not.toContain(g);
    const offerts = ["actifs", "a_verifier", "en_cours", "retires", "fermes"].map(gesteDeLOnglet);
    expect(offerts).toEqual([null, null, "classer", "remettre", null]);
  });

  it("classe les seuls dossiers jamais signés, et dit lesquels sont refusés et pourquoi", async () => {
    h.classes.add(id(5));
    const r = await jouer({}, [1, 2, 3, 4, 5, 6, 9].map(id));
    expect(h.classer.mock.calls.map((c) => c[0])).toEqual([
      { apporteurId: id(1), motif: "Essai fictif" },
    ]);
    expect(r!.get("message")).toBe("1 faite, 6 refusées sur 7.");
    expect(lireRefus(r!.get("refus")!)).toEqual([
      { id: id(2), code: "engage" },
      { id: id(3), code: "engage" },
      { id: id(4), code: "engage" },
      { id: id(5), code: "deja" },
      { id: id(6), code: "efface" },
      { id: id(9), code: "introuvable" },
    ]);
  });

  it("remet un dossier classé, refuse celui qui ne l'est pas", async () => {
    h.classes.add(id(1));
    const r = await jouer({ onglet: "retires" }, [id(1), id(5)]);
    expect(h.remettre.mock.calls.map((c) => c[0])).toEqual([{ apporteurId: id(1) }]);
    expect(lireRefus(r!.get("refus")!)).toEqual([{ id: id(5), code: "pas_classe" }]);
    expect(h.classer).not.toHaveBeenCalled();
  });

  it("le refus de l'action unitaire laisse la ligne en échec", async () => {
    h.classer.mockResolvedValueOnce({ ok: false });
    const r = await jouer({}, [id(1)]);
    expect(r!.get("groupe")).toBe("erreur");
    expect(lireRefus(r!.get("refus")!)).toEqual([{ id: id(1), code: "echec" }]);
  });

  it("un « refus » écrit deux fois dans l'adresse ne fait pas tomber la page", () => {
    expect(lireRefus([`${id(1)}.deja`, `${id(2)}.deja`])).toEqual([]);
  });

  it("sans motif, sans confirmation ou sans ligne : rien n'est fait", async () => {
    for (const [champs, ids] of [
      [{ motif: "" }, [id(1)]],
      [{ compris: "" }, [id(1)]],
      [{}, []],
    ] as const)
      expect((await jouer(champs, [...ids]))!.get("groupe")).toBe("erreur");
    expect(h.classer).not.toHaveBeenCalled();
  });

  it("refusé côté serveur : rôle non administrateur, réglage éteint, onglet sans geste", async () => {
    for (const role of ["reader", "editor", "secretaire", "responsable_qualite", ""]) {
      h.role = role;
      expect(await jouer({}, [id(1)])).toBeNull();
    }
    h.role = "admin";
    expect(await jouer({ onglet: "actifs" }, [id(1)])).toBeNull();
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    expect(await jouer({}, [id(1)])).toBeNull();
    expect(h.classer).not.toHaveBeenCalled();
  });

  it("le retour garde la recherche et la page", async () => {
    const r = await jouer({ requete: "q=Fictif&tri=nom", page: "2" }, [id(1)]);
    expect([r!.get("q"), r!.get("page"), r!.get("tri")]).toEqual(["Fictif", "2", "nom"]);
  });
});
