import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  PHOTOS_FONDATEUR,
  PHOTO_FONDATEUR_PAR_DEFAUT,
  choisirPhotoParHachage,
  photoFondateurPour,
} from "../photo-fondateur";

const slugs = Array.from({ length: 200 }, (_, i) => `collaborateur-${i}-${(i * 7919) % 1000}`);

describe("photoFondateurPour", () => {
  it("rend toujours la même photo pour la même clé (1000 appels)", () => {
    const attendue = photoFondateurPour("jean-dupont");
    for (let i = 0; i < 1000; i += 1) expect(photoFondateurPour("jean-dupont")).toBe(attendue);
  });

  it("répartit raisonnablement 200 slugs : chaque photo servie, aucune au-delà de 35 %", () => {
    const comptes = new Map<string, number>();
    for (const s of slugs) {
      const p = photoFondateurPour(s);
      comptes.set(p.id, (comptes.get(p.id) ?? 0) + 1);
    }
    for (const p of PHOTOS_FONDATEUR) expect(comptes.get(p.id) ?? 0).toBeGreaterThan(0);
    for (const n of comptes.values()) expect(n / slugs.length).toBeLessThanOrEqual(0.35);
  });

  it("ajouter une 7e photo fictive ne change pas plus de 25 % des clés", () => {
    const avec = [...PHOTOS_FONDATEUR, { id: "portrait-fictif-16" }];
    const changees = slugs.filter(
      (s) => choisirPhotoParHachage(s, avec).id !== choisirPhotoParHachage(s, PHOTOS_FONDATEUR).id,
    );
    expect(changees.length / slugs.length).toBeLessThan(0.25);
  });

  it("sans clé : portrait n° 15, la photo par défaut", () => {
    expect(photoFondateurPour()).toBe(PHOTO_FONDATEUR_PAR_DEFAUT);
    expect(photoFondateurPour("")).toBe(PHOTO_FONDATEUR_PAR_DEFAUT);
    expect(PHOTO_FONDATEUR_PAR_DEFAUT.id).toBe("portrait-15");
  });

  it("la liste est figée, sans doublon, avec un alt précis par photo", () => {
    expect(Object.isFrozen(PHOTOS_FONDATEUR)).toBe(true);
    expect(new Set(PHOTOS_FONDATEUR.map((p) => p.id)).size).toBe(PHOTOS_FONDATEUR.length);
    expect(new Set(PHOTOS_FONDATEUR.map((p) => p.alt)).size).toBe(PHOTOS_FONDATEUR.length);
    for (const p of PHOTOS_FONDATEUR) expect(p.alt.trim().length).toBeGreaterThan(20);
  });

  it("les fichiers référencés (AVIF et WebP, 800 et 400) existent dans public", () => {
    for (const p of PHOTOS_FONDATEUR) {
      for (const src of [p.src800, p.src400]) {
        for (const chemin of [src, src.replace(/\.avif$/, ".webp")]) {
          expect(existsSync(join(process.cwd(), "public", chemin)), chemin).toBe(true);
        }
      }
    }
  });
});

describe("photoFondateurPour : valeurs figées", () => {
  // Ne change JAMAIS ces valeurs : elles garantissent que la photo attribuée à un collaborateur reste la
  // même après chaque déploiement. Si ce test rougit, tu as modifié le hachage ou les id : annule.
  const VALEURS_FIGEES: Record<string, string> = {
    "gaelle-nantes": "portrait-13",
    williams: "portrait-10",
    "jean-dupont": "portrait-11",
    "marie-lyon": "portrait-14",
    "paul-paris": "portrait-14",
    "lea-marseille": "portrait-15",
    "sophie-bordeaux": "portrait-14",
    "karim-lille": "portrait-15",
    "anais-toulouse": "portrait-12",
    "thomas-nice": "portrait-11",
    "camille-rennes": "portrait-15",
    "hugo-strasbourg": "portrait-12",
    "ines-montpellier": "portrait-10",
    "louis-grenoble": "portrait-15",
    "emma-dijon": "portrait-11",
  };

  it("15 slugs fixes donnent toujours le même id de photo", () => {
    expect(Object.keys(VALEURS_FIGEES)).toHaveLength(15);
    for (const [slug, id] of Object.entries(VALEURS_FIGEES)) {
      expect(photoFondateurPour(slug).id, slug).toBe(id);
    }
  });
});
