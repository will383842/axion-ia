// @vitest-environment node
// L'APERÇU RÉDUIT du kit réseaux (`rendreApercuReduit`) : rendu à la taille d'affichage (≈ 3 s au lieu de ~10 s),
// caches mémoire + disque (clé = visuel + données de la personne + versions), SANS toucher au téléchargement.
import { mkdtemp, readdir, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("../rendu/photo", () => ({ photoPng: async () => null }));

const suivi = vi.hoisted(() => ({ appels: 0 }));
vi.mock("satori", async (original) => {
  const vrai = ((await original()) as { default: (...a: unknown[]) => Promise<string> }).default;
  return {
    default: async (...a: unknown[]) => {
      suivi.appels++;
      return vrai(...a);
    },
  };
});

import { LARGEUR_RENDU_APERCU_KIT } from "../../miniatures";
import {
  VERSION_APERCUS,
  cleApercu,
  dimensionsReduites,
  rendreApercuReduit,
  rendreVisuel,
  viderCacheRendu,
} from "../rendu/rendu";
import { specVisuel } from "../zones";
import { PERSONNES } from "./__fixtures__/personnes";

vi.setConfig({ testTimeout: 120_000 });

const p = { ...PERSONNES[0]!, jetonPhoto: null };

beforeAll(async () => {
  process.env["KIT_APERCUS_DIR"] = await mkdtemp(join(tmpdir(), "kit-apercus-test-"));
});
afterAll(() => {
  delete process.env["KIT_APERCUS_DIR"];
});
beforeEach(() => {
  viderCacheRendu();
  suivi.appels = 0;
});

describe("dimensions et clé", () => {
  it("jamais plus large que LARGEUR_RENDU_APERCU_KIT, même rapport, jamais agrandi", () => {
    const fb = specVisuel("facebook", "banniere-ordinateur")!;
    const d = dimensionsReduites(fb);
    expect(d.largeur).toBe(LARGEUR_RENDU_APERCU_KIT);
    expect(Math.abs(d.hauteur / d.largeur - fb.hauteur / fb.largeur)).toBeLessThan(0.002);
    const profil = specVisuel("instagram", "photo-profil")!;
    expect(dimensionsReduites(profil).largeur).toBeLessThanOrEqual(LARGEUR_RENDU_APERCU_KIT);
  });

  it("la clé change avec le visuel, les données de la personne et la version ; pas avec l'ordre des champs", () => {
    const k = cleApercu(p, "facebook", "banniere-ordinateur");
    expect(cleApercu(p, "facebook", "banniere-telephone")).not.toBe(k);
    expect(cleApercu({ ...p, nom: "Autre" }, "facebook", "banniere-ordinateur")).not.toBe(k);
    expect(
      cleApercu(
        Object.fromEntries(Object.entries(p).reverse()) as typeof p,
        "facebook",
        "banniere-ordinateur",
      ),
    ).toBe(k);
    expect(VERSION_APERCUS).toBeGreaterThanOrEqual(1);
  });
});

describe("rendu réduit, caches et non-régression visuelle", () => {
  it("2 visuels : WebP aux bonnes dimensions, proche de l'ancien rendu réduit (écart moyen faible)", async () => {
    for (const [reseau, id] of [
      ["facebook", "banniere-ordinateur"],
      ["instagram", "publication-epinglee"],
    ] as const) {
      const reduit = await rendreApercuReduit(p, reseau, id);
      expect(reduit).not.toBeNull();
      const spec = specVisuel(reseau, id)!;
      const d = dimensionsReduites(spec);
      const m = await sharp(reduit!.octets).metadata();
      expect([m.format, m.width, m.height]).toEqual(["webp", d.largeur, d.hauteur]);
      // Référence : l'ancien chemin (PNG pleine taille, puis réduit à la même taille).
      const plein = await rendreVisuel(p, reseau, id);
      const ref = await sharp(plein!.octets)
        .resize({ width: d.largeur, height: d.hauteur, fit: "fill" })
        .removeAlpha()
        .raw()
        .toBuffer();
      const nouveau = await sharp(reduit!.octets).removeAlpha().raw().toBuffer();
      expect(nouveau.length).toBe(ref.length);
      let somme = 0;
      for (let i = 0; i < ref.length; i++) somme += Math.abs(ref[i]! - nouveau[i]!);
      // Écart moyen par canal, sur 255 : le rendu vectoriel réduit et le PNG réduit se ressemblent (anti-crénelage,
      // flous et WebP à 74 % près), sinon quelque chose a changé d'apparence.
      expect(somme / ref.length).toBeLessThan(6);
    }
  });

  it("2e demande : cache mémoire, puis cache disque après vidage mémoire ; un seul rendu satori", async () => {
    const a = await rendreApercuReduit(p, "facebook", "banniere-telephone");
    expect(suivi.appels).toBe(1);
    const b = await rendreApercuReduit(p, "facebook", "banniere-telephone");
    expect(b).toBe(a);
    expect(suivi.appels).toBe(1);
    viderCacheRendu(); // la mémoire est perdue, le disque reste
    const c = await rendreApercuReduit(p, "facebook", "banniere-telephone");
    expect(suivi.appels).toBe(1);
    expect(Buffer.compare(c!.octets, a!.octets)).toBe(0);
    const fichiers = await readdir(process.env["KIT_APERCUS_DIR"]!);
    expect(fichiers.filter((f) => f.endsWith(".webp")).length).toBeGreaterThanOrEqual(1);
    expect(fichiers.some((f) => f.endsWith(".tmp"))).toBe(false);
  });

  it("deux demandes simultanées : un seul rendu", async () => {
    const [a, b] = await Promise.all([
      rendreApercuReduit(p, "linkedin", "photo-profil"),
      rendreApercuReduit(p, "linkedin", "photo-profil"),
    ]);
    expect(a).toBe(b);
    expect(suivi.appels).toBe(1);
  });

  it("visuel inconnu : null ; demande abandonnée : rien n'est rendu", async () => {
    expect(await rendreApercuReduit(p, "facebook", "inconnu")).toBeNull();
    const stop = new AbortController();
    stop.abort();
    expect(
      await rendreApercuReduit(p, "tiktok", "photo-profil-cachet", { signal: stop.signal }),
    ).toBeNull();
    expect(suivi.appels).toBe(0);
  });

  it("le disque est ménagé : un aperçu de plus de 7 jours est retiré à l'écriture, un récent reste", async () => {
    const dossier = process.env["KIT_APERCUS_DIR"]!;
    const vieux = join(dossier, "vieux.webp");
    const recent = join(dossier, "recent.webp");
    await writeFile(vieux, "x");
    await writeFile(recent, "x");
    const il_y_a_8_jours = new Date(Date.now() - 8 * 24 * 3600 * 1000);
    await utimes(vieux, il_y_a_8_jours, il_y_a_8_jours);
    await rendreApercuReduit(p, "instagram", "photo-profil");
    const fichiers = await readdir(dossier);
    expect(fichiers).not.toContain("vieux.webp");
    expect(fichiers).toContain("recent.webp");
  });

  it("le téléchargement reste le PNG exact du réseau", async () => {
    const spec = specVisuel("facebook", "banniere-telephone")!;
    const plein = await rendreVisuel(p, "facebook", "banniere-telephone");
    const m = await sharp(plein!.octets).metadata();
    expect([m.format, m.width, m.height]).toEqual(["png", spec.largeur, spec.hauteur]);
  });
});
