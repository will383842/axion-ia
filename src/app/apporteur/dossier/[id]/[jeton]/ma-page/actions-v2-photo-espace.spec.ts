/**
 * @vitest-environment node
 *
 * « Garder » la photo de l'espace : le serveur relit LUI-MÊME la pièce du dossier et la passe par les mêmes contrôles
 * que la photo déposée ; « changer » : le fichier déposé l'emporte ; refus des contrôles : « photo_espace ».
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const m = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
  dossier: vi.fn(),
  enregistrer: vi.fn(),
  lireBrouillon: vi.fn(),
  lirePhoto: vi.fn(),
  vue: vi.fn(),
  piece: vi.fn(),
  demander: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({
  getClientIp: async () => "ip",
  getClientUserAgent: async () => "ua",
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.dossier }));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe", () => ({ demanderMaPage: m.demander }));
vi.mock("@/features/apporteurs-reseau/page-equipe-brouillon", () => ({
  enregistrerBrouillon: m.enregistrer,
  lireBrouillon: m.lireBrouillon,
  lirePhotoBrouillon: m.lirePhoto,
  viderBrouillon: vi.fn(),
  codePhoto: () => "photo_format",
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: m.vue,
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/pieces-chiffrement", () => ({
  lireContenuPiece: (b: Uint8Array) => b,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { pieceApporteur: { findFirst: m.piece } } }));
vi.mock("@/server/equipe/textes/ecrire", () => ({ ecrireTexte: vi.fn() }));

import { enregistrerBrouillonAction, preparerMaPageAction } from "./actions-v2";

const fd = (extra: Record<string, string | File> = {}) => {
  const f = new FormData();
  f.set("id", ID);
  f.set("jeton", "jeton-secret");
  f.set("accord", "oui");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};
const dest = async (p: Promise<void>) => {
  try {
    await p;
  } catch (e) {
    return (e as Error).message.replace("REDIRECT:", "");
  }
  throw new Error("aucune redirection");
};
const BASE = `/apporteur/dossier/${ID}/jeton-secret/ma-page`;

beforeEach(() => {
  vi.clearAllMocks();
  m.dossier.mockResolvedValue({ id: ID, statut: "signe", restreint: undefined });
  m.enregistrer.mockResolvedValue({ ok: true });
  m.lireBrouillon.mockResolvedValue(null);
  m.lirePhoto.mockResolvedValue(null);
  m.vue.mockResolvedValue({ etat: "aucune", aUnePhoto: false });
  m.piece.mockResolvedValue({
    id: "p",
    typeMime: "image/jpeg",
    contenu: { octets: Buffer.from("espace") },
  });
});

describe("photo d'espace gardée", () => {
  it("garder : le serveur relit la pièce DU dossier et l'enregistre comme photo", async () => {
    await dest(enregistrerBrouillonAction(fd({ photoEspace: "garder" })));
    expect(m.piece.mock.calls[0]![0].where.apporteurId).toBe(ID);
    expect(m.enregistrer.mock.calls[0]![1].photo.toString()).toBe("espace");
  });
  it("un identifiant de pièce venu du formulaire n'est jamais lu", async () => {
    await dest(
      enregistrerBrouillonAction(fd({ photoEspace: "garder", pieceId: "autre-dossier-piece" })),
    );
    expect(m.piece).toHaveBeenCalledTimes(1);
    expect(m.piece.mock.calls[0]![0].where.apporteurId).toBe(ID);
  });
  it("changer : le fichier déposé l'emporte, la pièce d'espace n'est pas lue", async () => {
    const f = new File(["depose"], "p.jpg", { type: "image/jpeg" });
    await dest(enregistrerBrouillonAction(fd({ photoEspace: "garder", photo: f })));
    expect(m.piece).not.toHaveBeenCalled();
    expect(m.enregistrer.mock.calls[0]![1].photo.toString()).toBe("depose");
  });
  it("choix « changer » sans fichier : rien n'est repris", async () => {
    await dest(enregistrerBrouillonAction(fd({ photoEspace: "changer" })));
    expect(m.piece).not.toHaveBeenCalled();
    expect(m.enregistrer.mock.calls[0]![1].photo).toBeNull();
  });
  it("photo déjà au brouillon ou sur la fiche : la photo d'espace ne l'écrase pas", async () => {
    m.lireBrouillon.mockResolvedValue({ reponses: {}, aUnePhoto: true });
    await dest(enregistrerBrouillonAction(fd({ photoEspace: "garder" })));
    expect(m.enregistrer.mock.calls[0]![1].photo).toBeNull();
    m.lireBrouillon.mockResolvedValue(null);
    m.vue.mockResolvedValue({ etat: "brouillon", aUnePhoto: true });
    await dest(enregistrerBrouillonAction(fd({ photoEspace: "garder" })));
    expect(m.enregistrer.mock.calls[1]![1].photo).toBeNull();
  });
  it("contrôles refusés au brouillon : photo_espace, jamais un code qui parle d'un fichier déposé", async () => {
    m.enregistrer.mockResolvedValue({ ok: false, code: "photo_petite" });
    expect(await dest(enregistrerBrouillonAction(fd({ photoEspace: "garder" })))).toBe(
      `${BASE}?e=photo_espace#groupe-photo`,
    );
  });
  it("préparer + garder : pas de photo_manque ; la photo brouillon part vers la fiche", async () => {
    m.lirePhoto.mockResolvedValue(Buffer.from("espace"));
    const u = await dest(preparerMaPageAction(fd({ photoEspace: "garder" })));
    expect(u).not.toContain("photo_manque");
    expect(m.enregistrer.mock.calls[0]![1].photo.toString()).toBe("espace");
  });
  it("préparer + garder refusé : photo_espace, sans photo_manque", async () => {
    m.enregistrer.mockResolvedValue({ ok: false, code: "photo_format" });
    const u = await dest(preparerMaPageAction(fd({ photoEspace: "garder" })));
    expect(u).toContain("photo_espace");
    expect(u).not.toContain("photo_manque");
  });
  it("pièce purgée ou remplacée (plus de photo courante) : rien repris, photo_manque habituel", async () => {
    m.piece.mockResolvedValue(null);
    const u = await dest(preparerMaPageAction(fd({ photoEspace: "garder" })));
    expect(u).toContain("photo_manque");
  });
});
