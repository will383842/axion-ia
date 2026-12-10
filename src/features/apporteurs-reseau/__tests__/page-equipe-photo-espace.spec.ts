/**
 * @vitest-environment node
 *
 * Reprise de la photo de l'espace : proposée seulement sans photo au brouillon ni sur la fiche ; la pièce est lue par
 * dossier (jamais par un identifiant de formulaire), ignorée si purgée ou remplacée ; jamais modifiée.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { pieceApporteur: { findFirst: m.findFirst } },
}));
vi.mock("../pieces-chiffrement", () => ({ lireContenuPiece: (b: Uint8Array) => b }));

import {
  ficheAUnePhotoUtilisable,
  lirePhotoEspace,
  photoEspaceAReprendre,
  reprisePhotoEspaceProposee,
} from "../page-equipe-photo-espace";

const piece = { id: "p1", typeMime: "image/jpeg", contenu: { octets: Buffer.from("img") } };

beforeEach(() => {
  vi.resetAllMocks();
  m.findFirst.mockResolvedValue(piece);
});

describe("lirePhotoEspace", () => {
  it("lit la dernière pièce photo non remplacée, non purgée, DU dossier demandé", async () => {
    const r = await lirePhotoEspace("d1");
    expect(r?.octets.toString()).toBe("img");
    const arg = m.findFirst.mock.calls[0]![0];
    expect(arg.where).toEqual({
      apporteurId: "d1",
      type: "photo",
      remplaceeAt: null,
      purgeeAt: null,
    });
    expect(arg.orderBy).toEqual({ deposeeAt: "desc" });
  });
  it("pièce absente (autre dossier, purgée, remplacée) ou sans octets : null", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await lirePhotoEspace("d1")).toBeNull();
    m.findFirst.mockResolvedValue({ ...piece, contenu: null });
    expect(await lirePhotoEspace("d1")).toBeNull();
  });
  it("n'écrit jamais : aucune méthode d'écriture sur la pièce", async () => {
    await lirePhotoEspace("d1");
    expect(Object.keys((await import("@/lib/prisma")).prisma.pieceApporteur)).toEqual([
      "findFirst",
    ]);
  });
});

describe("reprise proposée", () => {
  it("proposée seulement sans photo au brouillon ni sur la fiche, avec photo d'espace", async () => {
    expect(
      await reprisePhotoEspaceProposee({
        apporteurId: "d1",
        brouillonAUnePhoto: false,
        ficheAUnePhoto: false,
      }),
    ).toBe(true);
    for (const [b, f] of [
      [true, false],
      [false, true],
    ] as const) {
      expect(
        await reprisePhotoEspaceProposee({
          apporteurId: "d1",
          brouillonAUnePhoto: b,
          ficheAUnePhoto: f,
        }),
      ).toBe(false);
    }
  });
  it("pas de photo d'espace : pas de proposition", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(
      await reprisePhotoEspaceProposee({
        apporteurId: "d1",
        brouillonAUnePhoto: false,
        ficheAUnePhoto: false,
      }),
    ).toBe(false);
  });
  it("fiche retirée ou photo à refaire : la photo de la fiche ne compte pas", () => {
    expect(ficheAUnePhotoUtilisable({ aUnePhoto: true, etat: "retiree" })).toBe(false);
    expect(ficheAUnePhotoUtilisable({ aUnePhoto: true, etat: "photo_a_refaire" })).toBe(false);
    expect(ficheAUnePhotoUtilisable({ aUnePhoto: true, etat: "brouillon" })).toBe(true);
  });
});

describe("photoEspaceAReprendre", () => {
  const base = {
    apporteurId: "d1",
    choix: "garder" as FormDataEntryValue | null,
    photoDeposee: null as Buffer | null,
    brouillonAUnePhoto: false,
    ficheAUnePhoto: false,
  };
  it("garder : les octets de la photo d'espace", async () => {
    expect((await photoEspaceAReprendre(base))?.toString()).toBe("img");
  });
  it("changer, ou aucun choix : rien n'est lu", async () => {
    expect(await photoEspaceAReprendre({ ...base, choix: "changer" })).toBeNull();
    expect(await photoEspaceAReprendre({ ...base, choix: null })).toBeNull();
    expect(m.findFirst).not.toHaveBeenCalled();
  });
  it("fichier déposé : il l'emporte", async () => {
    expect(await photoEspaceAReprendre({ ...base, photoDeposee: Buffer.from("x") })).toBeNull();
    expect(m.findFirst).not.toHaveBeenCalled();
  });
  it("photo déjà au brouillon ou sur la fiche : pas écrasée", async () => {
    expect(await photoEspaceAReprendre({ ...base, brouillonAUnePhoto: true })).toBeNull();
    expect(await photoEspaceAReprendre({ ...base, ficheAUnePhoto: true })).toBeNull();
  });
  it("pièce purgée ou remplacée (plus rien de courant) : null", async () => {
    m.findFirst.mockResolvedValue(null);
    expect(await photoEspaceAReprendre(base)).toBeNull();
  });
});
