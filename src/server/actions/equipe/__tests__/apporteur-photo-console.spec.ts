/**
 * @vitest-environment node
 * DS-25 : « Retirer cette photo » depuis la console. Rôle sans droit refusé, motif fermé, apporteur lu en base
 * (jamais dans le formulaire), idempotent, aucune redirection ouverte.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const PHOTO = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const APP = "7a2d3b4c-5e6f-4071-9b8c-0d1e2f3a4b5c";
const RETOUR = "/fr/console/apporteurs/photos";
const m = vi.hoisted(() => ({
  session: vi.fn(),
  ligne: vi.fn(),
  retirer: vi.fn(),
  alerte: vi.fn(async () => "envoye"),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({ auth: m.session }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberPhoto: { findUnique: m.ligne },
    teamMember: { findUnique: async () => ({ firstName: "Camille" }) },
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterRetraitPhotoConsole: m.alerte,
}));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ retirerPhotoParLaConsole: m.retirer }));

import { retirerPhotoConsoleAction } from "../apporteur-photo-console";

const fd = (extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.set("photoId", PHOTO);
  f.set("motif", "pas_la_personne");
  f.set("retour", RETOUR);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};
const va = async (p: Promise<unknown>) => {
  try {
    await p;
    return "";
  } catch (e) {
    return (e as Error).message;
  }
};
const connecte = (role: string) => m.session.mockResolvedValue({ user: { id: "adm-1", role } });

beforeEach(() => {
  vi.clearAllMocks();
  connecte("admin");
  m.ligne.mockResolvedValue({ apporteurId: APP, etat: "publiee" });
  m.retirer.mockResolvedValue({ ok: true, photoId: PHOTO });
});

describe("droits", () => {
  it.each(["secretaire", "editor", "reader", "inconnu", ""])(
    "rôle « %s » refusé : rien n'est lu ni retiré",
    async (role) => {
      connecte(role);
      expect(await va(retirerPhotoConsoleAction(fd()))).toBe(`REDIRECT:${RETOUR}?retrait=refuse`);
      expect(m.ligne).not.toHaveBeenCalled();
      expect(m.retirer).not.toHaveBeenCalled();
    },
  );
  it("sans session : refusé", async () => {
    m.session.mockResolvedValue(null);
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=refuse");
    expect(m.retirer).not.toHaveBeenCalled();
  });
  it.each(["admin", "super_admin"])("rôle « %s » : retrait fait", async (role) => {
    connecte(role);
    expect(await va(retirerPhotoConsoleAction(fd()))).toBe(`REDIRECT:${RETOUR}?retrait=ok`);
  });
});

describe("entrées", () => {
  it("motif vide ou hors liste : refusé", async () => {
    expect(await va(retirerPhotoConsoleAction(fd({ motif: "" })))).toContain("retrait=motif");
    expect(await va(retirerPhotoConsoleAction(fd({ motif: "parce que" })))).toContain(
      "retrait=motif",
    );
    expect(m.retirer).not.toHaveBeenCalled();
  });
  it("identifiant de photo invalide : introuvable", async () => {
    expect(await va(retirerPhotoConsoleAction(fd({ photoId: "x" })))).toContain(
      "retrait=introuvable",
    );
  });
  it("l'apporteur vient de la ligne en base, pas du formulaire", async () => {
    await va(retirerPhotoConsoleAction(fd({ apporteurId: "autre" })));
    expect(m.retirer).toHaveBeenCalledWith({
      apporteurId: APP,
      photoId: PHOTO,
      motif: "pas_la_personne",
      adminUserId: "adm-1",
    });
  });
  it("adresse de retour libre : jamais suivie (pas de redirection ouverte)", async () => {
    expect(await va(retirerPhotoConsoleAction(fd({ retour: "https://evil.example/x" })))).toBe(
      "REDIRECT:/",
    );
  });
});

describe("alerte", () => {
  it("une ligne avec le prénom et le début du dossier, jamais le nom ; seulement après un vrai retrait", async () => {
    await va(retirerPhotoConsoleAction(fd()));
    expect(m.alerte).toHaveBeenCalledWith({ photoId: PHOTO, apporteurId: APP, prenom: "Camille" });
    m.alerte.mockClear();
    m.ligne.mockResolvedValue({ apporteurId: APP, etat: "retiree" });
    await va(retirerPhotoConsoleAction(fd()));
    expect(m.alerte).not.toHaveBeenCalled();
  });
  it("une panne de l'alerte ne casse pas le retrait", async () => {
    m.alerte.mockRejectedValueOnce(new Error("telegram"));
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=ok");
  });
});

describe("idempotence et pannes", () => {
  it("photo déjà retirée : « déjà », le circuit n'est pas rappelé", async () => {
    m.ligne.mockResolvedValue({ apporteurId: APP, etat: "retiree" });
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=deja");
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=deja");
    expect(m.retirer).not.toHaveBeenCalled();
  });
  it("course : le circuit répond « déjà retirée » : même résultat, sans erreur", async () => {
    m.retirer.mockResolvedValue({ ok: false, erreur: "Photo introuvable ou déjà retirée." });
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=deja");
  });
  it("photo inconnue ou sans apporteur : introuvable", async () => {
    m.ligne.mockResolvedValue(null);
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=introuvable");
    m.ligne.mockResolvedValue({ apporteurId: null, etat: "publiee" });
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=introuvable");
  });
  it("panne : « échec » poli", async () => {
    m.retirer.mockRejectedValue(new Error("boom"));
    expect(await va(retirerPhotoConsoleAction(fd()))).toContain("retrait=echec");
  });
});
