/**
 * @vitest-environment node
 *
 * Brouillon de « Ma page » v2 : clés inconnues écartées, troncature, plafond de 20 000 caractères, photo sous
 * `racinePrivee()/brouillons/`, ancien fichier retiré, vidage par `update` (jamais de suppression de ligne).
 */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const RACINE = mkdtempSync(join(tmpdir(), "brouillon-"));
process.env["TEAM_PHOTO_PRIVATE_PATH"] = RACINE; // le module de vidage calcule la même racine
const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  upsert: vi.fn(),
  updateMany: vi.fn(),
  del: vi.fn(),
  delMany: vi.fn(),
  traiter: vi.fn(),
  reencoder: vi.fn(),
}));
vi.mock("server-only", () => ({}));
const controle = vi.hoisted(() => ({ recu: vi.fn(async () => undefined) }));
vi.mock("@/server/careers/cv-storage", () => ({ controlerFichierRecu: controle.recu }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPageBrouillon: {
      findUnique: m.findUnique,
      upsert: m.upsert,
      updateMany: m.updateMany,
      delete: m.del,
      deleteMany: m.delMany,
    },
  },
}));
vi.mock("@/server/equipe/photo-collaborateur", () => ({
  racinePrivee: () => RACINE,
  traiterPhoto: m.traiter,
  reencoderSansMetadonnees: m.reencoder,
}));

import {
  BROUILLON_TOTAL_MAX,
  enregistrerBrouillon,
  lireBrouillon,
  lirePhotoBrouillon,
  nettoyerReponses,
  viderBrouillon,
} from "../page-equipe-brouillon";

const ID = "11111111-1111-4111-8111-111111111111";
const fichiers = () =>
  existsSync(join(RACINE, "brouillons")) ? readdirSync(join(RACINE, "brouillons")) : [];

beforeEach(() => {
  vi.resetAllMocks();
  m.findUnique.mockResolvedValue(null);
  m.upsert.mockResolvedValue({});
  m.updateMany.mockResolvedValue({ count: 1 });
  m.traiter.mockResolvedValue({ ok: true, format: "jpeg", avertissements: [] });
  m.reencoder.mockImplementation(async () => Buffer.from("ré-encodé par Sharp"));
  rmSync(join(RACINE, "brouillons"), { recursive: true, force: true });
});
afterAll(() => rmSync(RACINE, { recursive: true, force: true }));

describe("nettoyerReponses", () => {
  it("écarte les clés inconnues", () => {
    expect(nettoyerReponses({ prenom: "Camille", linkedin: "x", __proto__x: "y" })).toEqual({
      prenom: "Camille",
    });
  });
  it("tronque chaque valeur à son maximum", () => {
    const r = nettoyerReponses({
      intitule: "a".repeat(500),
      presenteeComme: "collaboratrice-trop-long",
    });
    expect(r["intitule"]).toHaveLength(120);
    expect(r["presenteeComme"]).toHaveLength(14);
  });
  it("garde entiers « collaboratrice » et « collaborateur » (ZE-C B1)", () => {
    expect(nettoyerReponses({ presenteeComme: "collaboratrice" })["presenteeComme"]).toBe(
      "collaboratrice",
    );
    expect(nettoyerReponses({ presenteeComme: "collaborateur" })["presenteeComme"]).toBe(
      "collaborateur",
    );
  });
  it("borne le total à 20 000 caractères", () => {
    const gros = Object.fromEntries(
      [
        "presentation",
        "chemin_ia",
        "pourquoi_axion",
        "etape_1_texte",
        "etape_2_texte",
        "etape_3_texte",
        "etape_4_texte",
        "secteur_1_phrase",
        "secteur_2_phrase",
        "secteur_3_phrase",
        "terrain_phrase",
        "terrain_temps_perdu",
        "terrain_comprendre",
        "region_aime",
        "zone",
        "reseaux",
      ].map((k) => [k, "x".repeat(2000)]),
    );
    const total = Object.values(nettoyerReponses(gros)).reduce((n, v) => n + v.length, 0);
    expect(total).toBeLessThanOrEqual(BROUILLON_TOTAL_MAX);
  });
});

describe("choix « En quelques clics » (A1)", () => {
  const CHOIX = {
    types_entreprises: "artisans ; PME",
    qualites: "l'écoute ; la rigueur",
    facon_travailler: "par téléphone",
  };
  it("nettoyerReponses garde les trois listes de choix, et retire toujours les clés inconnues", () => {
    const r = nettoyerReponses({ prenom: "Camille", ...CHOIX, inconnue: "x", linkedin: "y" });
    expect(r).toEqual({ prenom: "Camille", ...CHOIX });
  });
  it("tronque un choix à 300 signes", () => {
    expect(nettoyerReponses({ qualites: "a".repeat(400) })["qualites"]).toHaveLength(300);
  });
  it("enregistrerBrouillon écrit les choix dans la ligne", async () => {
    await enregistrerBrouillon(ID, { reponses: { ...CHOIX }, afficherVille: false });
    expect(m.upsert.mock.calls[0]![0].update.reponses).toEqual(CHOIX);
  });
});

describe("le texte seul n'efface jamais la photo (A6)", () => {
  it("photo absente : ni photoChemin ni photoAvertissement dans l'écriture, aucun fichier retiré", async () => {
    m.findUnique.mockResolvedValue({ photoChemin: "brouillons/existante.jpg" });
    await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: false,
      photo: null,
    });
    const { update } = m.upsert.mock.calls[0]![0];
    expect(update).not.toHaveProperty("photoChemin");
    expect(update).not.toHaveProperty("photoAvertissement");
    expect(m.traiter).not.toHaveBeenCalled();
  });
});

describe("enregistrerBrouillon", () => {
  it("écrit la photo sous racinePrivee()/brouillons/<uuid>.<ext> et l'ancienne est retirée du disque", async () => {
    await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: true,
      photo: Buffer.from("un"),
    });
    const [premier] = fichiers();
    expect(premier).toMatch(/^[0-9a-f-]{36}\.jpg$/);
    const relatif = m.upsert.mock.calls[0]![0].create.photoChemin as string;
    expect(relatif).toBe(`brouillons/${premier}`);

    m.findUnique.mockResolvedValue({ photoChemin: relatif });
    await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: false,
      photo: Buffer.from("deux"),
    });
    expect(fichiers()).toHaveLength(1);
    expect(fichiers()[0]).not.toBe(premier);
  });

  it("B2 : le fichier du brouillon est la version ré-encodée (sans métadonnées), jamais l'original", async () => {
    const original = Buffer.from("ORIGINAL-AVEC-EXIF-GPS");
    await enregistrerBrouillon(ID, { reponses: {}, afficherVille: false, photo: original });
    expect(m.reencoder).toHaveBeenCalledWith(original, "jpeg");
    const [nom] = fichiers();
    const contenu = readFileSync(join(RACINE, "brouillons", nom!));
    expect(contenu.toString()).toBe("ré-encodé par Sharp");
    expect(contenu.includes(original)).toBe(false);
  });

  it("B2 : ré-encodage impossible : photo_format, rien n'est écrit sur le disque", async () => {
    m.reencoder.mockResolvedValue(null);
    const r = await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: false,
      photo: Buffer.from("x"),
    });
    expect(r).toEqual({ ok: false, code: "photo_format" });
    expect(fichiers()).toHaveLength(0);
  });

  it("avertissements : floue_petite si les deux, sinon la seule valeur", async () => {
    m.traiter.mockResolvedValue({ ok: true, format: "png", avertissements: ["petite", "floue"] });
    await enregistrerBrouillon(ID, { reponses: {}, afficherVille: false, photo: Buffer.from("x") });
    expect(m.upsert.mock.calls[0]![0].create.photoAvertissement).toBe("floue_petite");
    m.traiter.mockResolvedValue({ ok: true, format: "png", avertissements: ["petite"] });
    await enregistrerBrouillon(ID, { reponses: {}, afficherVille: false, photo: Buffer.from("x") });
    expect(m.upsert.mock.calls[1]![0].create.photoAvertissement).toBe("petite");
  });

  it("photo refusée : le code est rendu, les réponses sont tout de même enregistrées, aucun fichier", async () => {
    m.traiter.mockResolvedValue({
      ok: false,
      erreur: "La photo doit mesurer au moins 400 px de côté.",
    });
    const r = await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: false,
      photo: Buffer.from("x"),
    });
    expect(r).toEqual({ ok: false, code: "photo_petite" });
    expect(m.upsert).toHaveBeenCalledTimes(1);
    expect(m.upsert.mock.calls[0]![0].update).not.toHaveProperty("photoChemin");
    expect(fichiers()).toHaveLength(0);
  });

  it("photo de plus de 5 Mo : photo_lourde avant tout traitement", async () => {
    const r = await enregistrerBrouillon(ID, {
      reponses: {},
      afficherVille: false,
      photo: Buffer.alloc(5 * 1024 * 1024 + 1),
    });
    expect(r).toEqual({ ok: false, code: "photo_lourde" });
    expect(m.traiter).not.toHaveBeenCalled();
  });

  it("toute autre erreur de la photo : photo_format", async () => {
    m.traiter.mockResolvedValue({
      ok: false,
      erreur: "Format refusé : JPEG, PNG ou WebP seulement.",
    });
    const r = await enregistrerBrouillon(ID, {
      reponses: {},
      afficherVille: false,
      photo: Buffer.from("x"),
    });
    expect(r).toEqual({ ok: false, code: "photo_format" });
  });
});

describe("lireBrouillon / lirePhotoBrouillon", () => {
  it("table absente (P2021) : pas de brouillon", async () => {
    m.findUnique.mockRejectedValue({ code: "P2021" });
    expect(await lireBrouillon(ID)).toBeNull();
    expect(await lirePhotoBrouillon(ID)).toBeNull();
  });
  it("brouillon VIDE (aucune réponse, aucune photo) : lu comme absent, afficherVille ignoré", async () => {
    m.findUnique.mockResolvedValue({
      reponses: {},
      afficherVille: true,
      photoChemin: null,
      photoAvertissement: null,
      majAt: new Date(),
    });
    expect(await lireBrouillon(ID)).toBeNull();
  });
  it("brouillon rempli : réponses, photo, avertissement", async () => {
    m.findUnique.mockResolvedValue({
      reponses: { prenom: "Camille", inconnue: "x" },
      afficherVille: true,
      photoChemin: "brouillons/" + "a".repeat(36) + ".jpg",
      photoAvertissement: "floue",
      majAt: new Date(),
    });
    expect(await lireBrouillon(ID)).toMatchObject({
      reponses: { prenom: "Camille" },
      afficherVille: true,
      aUnePhoto: true,
      photoAvertissement: "floue",
    });
  });
  it("refuse tout chemin qui ne ressemble pas à brouillons/<uuid>.<ext>", async () => {
    m.findUnique.mockResolvedValue({ photoChemin: "../../etc/passwd" });
    expect(await lirePhotoBrouillon(ID)).toBeNull();
  });
});

describe("viderBrouillon", () => {
  it("fait un update (jamais delete ni deleteMany) et retire le fichier du disque", async () => {
    await enregistrerBrouillon(ID, {
      reponses: { prenom: "Camille" },
      afficherVille: false,
      photo: Buffer.from("x"),
    });
    const relatif = m.upsert.mock.calls[0]![0].create.photoChemin as string;
    m.findUnique.mockResolvedValue({ photoChemin: relatif });
    await viderBrouillon(ID);
    expect(m.updateMany).toHaveBeenCalledWith({
      where: { apporteurId: ID },
      data: { reponses: {}, photoChemin: null, photoAvertissement: null },
    });
    expect(m.del).not.toHaveBeenCalled();
    expect(m.delMany).not.toHaveBeenCalled();
    expect(fichiers()).toHaveLength(0);
  });
});

describe("antivirus sur la photo du brouillon", () => {
  it("la photo gardée part au contrôle ; le texte seul, non", async () => {
    await enregistrerBrouillon(ID, { reponses: {}, afficherVille: false, photo: null });
    expect(controle.recu).not.toHaveBeenCalled();
    const original = Buffer.from("octets reçus");
    await enregistrerBrouillon(ID, { reponses: {}, afficherVille: false, photo: original });
    expect(controle.recu.mock.calls).toEqual([[original, "photo d'apporteur"]]);
  });
});
