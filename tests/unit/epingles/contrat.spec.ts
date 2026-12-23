import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BORNES_PAR_TYPE,
  CREDIT_VISIBLE,
  CorpsEpingleSchema,
  CorpsRetraitSchema,
  TYPES_VISUEL,
  ratioPermis,
} from "../../../src/server/epingles/contrat";
import { IDENTITE_LEGALE } from "../../../src/lib/identite-legale-ssot";

const valide = () =>
  JSON.parse(
    readFileSync(join(process.cwd(), "docs/epingles/contrat/epingle-exemple.json"), "utf8"),
  );
const erreurs = (corps: unknown) => {
  const r = CorpsEpingleSchema.safeParse(corps);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
};
const avec = (patch: Record<string, unknown>) => ({ ...valide(), ...patch });

describe("contrat du corps de requête", () => {
  it("l'exemple du dépôt est valide", () => {
    expect(erreurs(valide())).toEqual([]);
  });
  it("le crédit visible est la dénomination légale", () => {
    expect(CREDIT_VISIBLE).toBe(IDENTITE_LEGALE.legalName);
  });

  describe("type", () => {
    for (const t of ["story", "carrousel", "video", "inconnu"])
      it(`type « ${t} » refusé en V1`, () => {
        expect(erreurs(avec({ type: t })).join()).toContain("type pas encore reçu");
      });
  });

  describe("bornes par type", () => {
    it("couvre les quatre types", () => {
      expect(Object.keys(BORNES_PAR_TYPE).sort()).toEqual([...TYPES_VISUEL].sort());
    });
    it("épingle : 2:3 ±1 %, largeur ≥ 1000", () => {
      expect(ratioPermis("epingle", 1000, 1500)).toBe(true);
      expect(ratioPermis("epingle", 1000, 1514)).toBe(true);
      expect(ratioPermis("epingle", 1000, 1516)).toBe(false);
      expect(ratioPermis("epingle", 1000, 1000)).toBe(false);
      expect(BORNES_PAR_TYPE.epingle.largeurMin).toBe(1000);
    });
    it("story 9:16, carrousel 1:1 ou 4:5, vidéo aucune image", () => {
      expect(ratioPermis("story", 1080, 1920)).toBe(true);
      expect(ratioPermis("carrousel", 1080, 1080)).toBe(true);
      expect(ratioPermis("carrousel", 1080, 1350)).toBe(true);
      expect(ratioPermis("carrousel", 1080, 1920)).toBe(false);
      expect(ratioPermis("video", 1080, 1920)).toBe(false);
      expect(BORNES_PAR_TYPE.carrousel).toMatchObject({ imagesMin: 2, imagesMax: 10 });
      expect(BORNES_PAR_TYPE.story.largeurMin).toBe(1080);
    });
    it("largeur < 1000 refusée", () => {
      const c = avec({ image: { ...valide().image, largeur: 800, hauteur: 1200 } });
      expect(erreurs(c).join()).toContain("largeur minimale 1000");
    });
    it("ratio hors bornes refusé", () => {
      const c = avec({ image: { ...valide().image, hauteur: 1000 } });
      expect(erreurs(c).join()).toContain("ratio hors bornes");
    });
    it("épingle : index 0 seulement", () => {
      expect(erreurs(avec({ index: 1 })).join()).toContain("index hors bornes");
    });
    it("taille > 20 Mo, mime autre que png/jpeg refusés", () => {
      expect(erreurs(avec({ image: { ...valide().image, taille: 21 * 1024 * 1024 } })).length).toBe(
        1,
      );
      expect(erreurs(avec({ image: { ...valide().image, mime: "image/webp" } })).length).toBe(1);
    });
  });

  describe("image : hôte du relais figé (SSRF)", () => {
    for (const url of [
      "https://autre.exemple.com/api/medias-publics/x/image.png",
      "http://studio.axion-ia.com/api/medias-publics/x/image.png",
      "https://studio.axion-ia.com/autre/chemin.png",
      "https://studio.axion-ia.com:8443/api/medias-publics/x/image.png",
      "https://u:p@studio.axion-ia.com/api/medias-publics/x/image.png",
      "https://studio.axion-ia.com.evil.test/api/medias-publics/x/image.png",
    ])
      it(`refuse ${url}`, () => {
        expect(erreurs(avec({ image: { ...valide().image, url } })).length).toBeGreaterThan(0);
      });
  });

  describe("source", () => {
    const tiers = {
      genre: "tiers",
      photographe: "A. Photographe",
      urlPhoto: "https://unsplash.com/photos/x",
      licence: "unsplash",
    };
    it("tiers complet accepté", () => {
      expect(erreurs(avec({ source: tiers }))).toEqual([]);
    });
    for (const champ of ["photographe", "urlPhoto", "licence"])
      it(`tiers sans ${champ} refusé`, () => {
        const s: Record<string, unknown> = { ...tiers };
        delete s[champ];
        expect(erreurs(avec({ source: s })).length).toBeGreaterThan(0);
      });
    it("tiers avec licence inconnue ou Unsplash+ refusé", () => {
      expect(erreurs(avec({ source: { ...tiers, licence: "unsplash+" } })).length).toBeGreaterThan(
        0,
      );
      expect(erreurs(avec({ source: { ...tiers, licence: "cc-by" } })).length).toBeGreaterThan(0);
    });
    it("maison ne porte aucun crédit de tiers", () => {
      expect(
        erreurs(avec({ source: { genre: "maison", photographe: "X" } })).length,
      ).toBeGreaterThan(0);
    });
  });

  describe("personne", () => {
    it("aucune et williams acceptées", () => {
      expect(erreurs(avec({ personne: "williams" }))).toEqual([]);
    });
    for (const p of ["client", "autre", "", "Williams"])
      it(`« ${p} » refusée`, () => {
        expect(erreurs(avec({ personne: p })).length).toBeGreaterThan(0);
      });
  });

  describe("chemin", () => {
    it("hors liste fermée : page sans emplacement", () => {
      const c = avec({
        chemin: "/fr/contact",
        lienZernio: "https://axion-ia.com/fr/contact",
      });
      expect(erreurs(c).join()).toContain("page sans emplacement");
    });
    it("hors /fr/, avec paramètres ou slash final refusé", () => {
      for (const chemin of ["/en/roi", "/roi", "/fr/roi?x=1", "/fr/roi/", "/fr/roi#a"])
        expect(
          erreurs(avec({ chemin, lienZernio: "https://axion-ia.com/fr/roi" })).length,
          chemin,
        ).toBeGreaterThan(0);
    });
    it("différent de la cible calculée depuis lienZernio : chemin incohérent", () => {
      const c = avec({ chemin: "/fr/roi" });
      expect(erreurs(c).join()).toContain("chemin incohérent");
    });
    it("lienZernio vers une page croisée redirigée : le chemin est le pilier", () => {
      const lien = "https://axion-ia.com/fr/secteurs/btp_immobilier/audit?utm_source=pinterest";
      expect(erreurs(avec({ lienZernio: lien }))).toEqual([]);
      expect(
        erreurs(avec({ lienZernio: lien, chemin: "/fr/secteurs/btp_immobilier/audit" })).length,
      ).toBeGreaterThan(0);
    });
    it("lien hors du site refusé", () => {
      expect(
        erreurs(avec({ lienZernio: "https://exemple.com/fr/secteurs/btp_immobilier" })).join(),
      ).toContain("lien hors du site");
    });
  });

  describe("textes", () => {
    it("bornes : alt 80 à 500, légende 10 à 160, infographie ≤ 2000", () => {
      expect(erreurs(avec({ texteAlternatif: "court" })).length).toBeGreaterThan(0);
      expect(erreurs(avec({ texteAlternatif: "a".repeat(501) })).length).toBeGreaterThan(0);
      expect(erreurs(avec({ legende: "court" })).length).toBeGreaterThan(0);
      expect(erreurs(avec({ legende: "a".repeat(161) })).length).toBeGreaterThan(0);
      expect(erreurs(avec({ texteInfographie: "a".repeat(2001) })).length).toBeGreaterThan(0);
      expect(erreurs(avec({ texteInfographie: null }))).toEqual([]);
    });
    it("liste partagée appliquée aux quatre champs", () => {
      for (const champ of ["texteAlternatif", "legende", "titre", "texteInfographie"]) {
        const base =
          champ === "texteAlternatif" ? valide().texteAlternatif : "Un texte sain pour l'image";
        expect(erreurs(avec({ [champ]: `${base} ${"Williams seul"}` })).join(), champ).toContain(
          champ,
        );
      }
    });
    it("Grenoble (siège) n'est plus refusée", () => {
      expect(erreurs(avec({ legende: "Une équipe à Grenoble pour vous" })).join()).not.toContain(
        "Grenoble",
      );
    });
  });

  describe("nomFichier", () => {
    for (const n of [
      "ab",
      "A-majuscule-x",
      "avec espace",
      "axion-ia-btp",
      "btp-2026-12-02",
      "btp-20261202",
    ])
      it(`refuse « ${n} »`, () => {
        expect(erreurs(avec({ nomFichier: n })).length).toBeGreaterThan(0);
      });
  });

  it("clé inconnue refusée (contrat strict) et visuelId mal formé refusé", () => {
    expect(erreurs(avec({ ancienneCle: "ep2-abc" })).length).toBeGreaterThan(0);
    expect(erreurs(avec({ visuelId: "abc" })).length).toBeGreaterThan(0);
    expect(
      erreurs(avec({ sha: undefined, image: { ...valide().image, sha256: "ABC" } })).length,
    ).toBeGreaterThan(0);
  });

  it("corps du DELETE : visuelId seul ou avec index", () => {
    expect(CorpsRetraitSchema.safeParse({ version: 1, visuelId: "vis_ab" }).success).toBe(true);
    expect(CorpsRetraitSchema.safeParse({ version: 1, visuelId: "vis_ab", index: 2 }).success).toBe(
      true,
    );
    expect(CorpsRetraitSchema.safeParse({ version: 1, visuelId: "ab" }).success).toBe(false);
  });
});
