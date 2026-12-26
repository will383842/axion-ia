// Point fait après un rendez-vous : sur un échange apporteur, administrateurs seulement ;
// les rendez-vous clients gardent leur liste de rôles.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  trouver: vi.fn(),
  enregistrer: vi.fn(async () => undefined),
}));

vi.mock("@/auth", () => ({ auth: h.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("@/lib/prisma", () => ({ prisma: { calendlyEvent: { findUnique: h.trouver } } }));
vi.mock("@/features/dossier-client/suivi", () => ({ enregistrerSuivi: h.enregistrer }));

import { enregistrerSuiviAction } from "../suivi-actions";

const APPORTEUR = {
  id: "evt_1",
  eventTypeName: "Échange apporteur (15 min)",
  typeRendezVous: "apporteur",
};
const APPORTEUR_PAR_NOM = { ...APPORTEUR, typeRendezVous: null };
const CLIENT = { id: "evt_1", eventTypeName: "Appel découverte", typeRendezVous: "entreprise" };

function fd(): FormData {
  const f = new FormData();
  f.set("calendlyEventId", "evt_1");
  f.set("issue", "absent");
  return f;
}

function jouer(role: string, rdv: object) {
  h.auth.mockResolvedValue({ user: { id: "u1", email: "x@example.com", role } });
  h.trouver.mockResolvedValue(rdv);
  return enregistrerSuiviAction({ etat: "initial" }, fd());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("échange apporteur", () => {
  it.each([APPORTEUR, APPORTEUR_PAR_NOM])("rédacteur refusé, rien n'est écrit", async (rdv) => {
    expect(await jouer("editor", rdv)).toEqual({
      etat: "erreur",
      message: "Votre rôle ne permet pas de faire le point de cet échange.",
    });
    expect(h.enregistrer).not.toHaveBeenCalled();
  });

  it.each(["admin", "super_admin"])("%s accepté", async (role) => {
    expect(await jouer(role, APPORTEUR)).toMatchObject({ etat: "ok" });
    expect(h.enregistrer).toHaveBeenCalledTimes(1);
  });
});

describe("rendez-vous client", () => {
  it.each(["editor", "admin", "super_admin"])("%s accepté", async (role) => {
    expect(await jouer(role, CLIENT)).toMatchObject({ etat: "ok" });
    expect(h.enregistrer).toHaveBeenCalledTimes(1);
  });
});
