// Fiche B6 — l'action : super_admin seul, case obligatoire, une seule écriture, trace au journal.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  user: "adm-1" as string | undefined,
  console: true,
  ajout: vi.fn(),
  log: vi.fn(async () => ({})),
}));

class Redirect extends Error {
  constructor(public cible: string) {
    super(cible);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (c: string) => {
    throw new Redirect(c);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));
vi.mock("@/auth", () => ({
  auth: async () => (h.user ? { user: { id: h.user, role: h.role } } : null),
}));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: h.log } } }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => h.console,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  ajouterCartesAChallengePublie: h.ajout,
}));

import { ajouterCartesAfficheAction } from "../actions-cartes-affiche-console";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const va = async (f: FormData): Promise<string> => {
  try {
    await ajouterCartesAfficheAction(f);
  } catch (e) {
    if (e instanceof Redirect) return e.cible;
    throw e;
  }
  return "";
};

beforeEach(() => {
  h.role = "super_admin";
  h.user = "adm-1";
  h.console = true;
  h.ajout.mockReset().mockResolvedValue({ ok: true });
  h.log.mockClear();
});

describe("ajouterCartesAfficheAction", () => {
  it("super_admin + case cochée : écrit une fois et trace", async () => {
    expect(await va(fd({ id: ID, confirmer: "oui" }))).toContain("retour=cartes_ajoutees");
    expect(h.ajout).toHaveBeenCalledTimes(1);
    expect(h.ajout).toHaveBeenCalledWith(ID, "adm-1");
    expect(h.log).toHaveBeenCalledTimes(1);
  });
  it("admin (pas super_admin) : refus, rien écrit", async () => {
    h.role = "admin";
    expect(await va(fd({ id: ID, confirmer: "oui" }))).toContain("erreur=role_cartes");
    expect(h.ajout).not.toHaveBeenCalled();
  });
  it("sans session : refus", async () => {
    h.user = undefined;
    expect(await va(fd({ id: ID, confirmer: "oui" }))).toContain("erreur=session");
    expect(h.ajout).not.toHaveBeenCalled();
  });
  it("case non cochée : refus", async () => {
    expect(await va(fd({ id: ID }))).toContain("erreur=cartes_confirmer");
    expect(h.ajout).not.toHaveBeenCalled();
  });
  it("console éteinte : refus", async () => {
    h.console = false;
    expect(await va(fd({ id: ID, confirmer: "oui" }))).toContain("erreur=eteint");
  });
  it("identifiant invalide : refus", async () => {
    expect(await va(fd({ id: "x", confirmer: "oui" }))).toContain("erreur=inconnu");
    expect(h.ajout).not.toHaveBeenCalled();
  });
  it("refus du contrôle (second appel, règlement sans le motif…) : code rendu, aucune trace", async () => {
    h.ajout.mockResolvedValue({ ok: false, code: "cartes_deja", message: "" });
    expect(await va(fd({ id: ID, confirmer: "oui" }))).toContain("erreur=cartes_deja");
    expect(h.log).not.toHaveBeenCalled();
  });
});
