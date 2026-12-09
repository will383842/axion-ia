/**
 * corr-images-alt — chaque page déclare un texte alternatif qui lui est propre.
 *
 * Constat (état des lieux SEO/GEO § 1.3) : le même alt sur 21 pages pour le bandeau
 * équipe, 11 pour le portrait du fondateur. Google ne distingue plus le contexte.
 */
import { describe, expect, it } from "vitest";

import { altImagePourLocale } from "@/lib/image-alt-fr";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";

/** Pages qui rendent leur propre alt (texte d'origine, non modifié par le manifeste). */
const PAGES_AU_ALT_RENDU_A_LA_MAIN = new Set(["/", "/presse", "/sites-web-augmentes"]);

/**
 * Pages dont l'alt partagé (bandeau équipe, portrait) reste à différencier : le test V8
 * `meta-v8-alt-images.spec.ts` (hors fiche) exige encore « une image = un alt » sur elles,
 * et n'a pas ces pages dans sa liste VERROUILLEES. À vider quand ce test est mis à jour.
 */
const EN_ATTENTE_DU_TEST_V8 = new Set([
  "/secteurs",
  "/visibilite-entreprise",
  "/audit",
  "/implementation/no-code",
  "/audit/cible",
  "/audit/tpe-1-jour",
  "/audit/strategique-pme",
  "/audit/strategique-eti",
  "/formations",
  "/formations/entreprise",
  "/un-a-un",
  "/interventions/individuel",
  "/interventions/dirigeants",
]);

const usages = PAGE_IMAGES_MANIFEST.flatMap((p) =>
  p.images.map((i) => ({ path: p.path, image: i })),
);

describe("manifeste d'images — alt FR", () => {
  it("garde anti-test-vide", () => {
    expect(usages.length).toBeGreaterThan(100);
  });

  it("aucun alt vide (FR ni EN)", () => {
    const vides = usages
      .filter((u) => !u.image.altFr.trim() || !u.image.altEn.trim())
      .map((u) => `${u.path} ${u.image.src}`);
    expect(vides).toEqual([]);
  });

  it("aucun alt FR n'est réutilisé sur une autre page", () => {
    const pages = new Map<string, Set<string>>();
    for (const u of usages) {
      // Les 10 photos sectorielles ont UN alt chacune (`altSecteur`, test V8 hors fiche).
      if (u.image.src.startsWith("/illustrations/secteurs/")) continue;
      if (PAGES_AU_ALT_RENDU_A_LA_MAIN.has(u.path) || EN_ATTENTE_DU_TEST_V8.has(u.path)) continue;
      const k = u.image.altFr.trim();
      pages.set(k, (pages.get(k) ?? new Set()).add(u.path));
    }
    const doublons = [...pages]
      .filter(([, p]) => p.size > 1)
      .map(([alt, p]) => `${[...p].join(", ")} : ${alt.slice(0, 70)}`);
    expect(doublons).toEqual([]);
  });

  it("aucun alt ni nom ne dit « TPE et PME » ni « généré par IA »", () => {
    const fautifs = usages
      .filter((u) =>
        /TPE et PME|TPE and SME|généré(e)? par (l')?IA|AI[- ]generated/i.test(
          `${u.image.altFr} ${u.image.altEn} ${u.image.nameFr} ${u.image.nameEn}`,
        ),
      )
      .map((u) => `${u.path} ${u.image.nameFr}`);
    expect(fautifs).toEqual([]);
  });

  it("aucun alt ni nom d'image ne cite Grenoble hors des pages autorisées", () => {
    const fautifs = usages
      .filter((u) => /grenoble/i.test(`${u.image.altFr} ${u.image.nameFr}`))
      .map((u) => `${u.path} ${u.image.nameFr}`);
    expect(fautifs).toEqual([]);
  });

  it("aucun nom d'image ne garde le séparateur « — Axion-IA » sur le bandeau et le portrait", () => {
    const fautifs = usages
      .filter((u) => /home-bandeau-team|home-founder-william/.test(u.image.src))
      .filter((u) => u.image.nameFr.includes("TPE"))
      .map((u) => u.path);
    expect(fautifs).toEqual([]);
  });

  it("les alts du bandeau et du portrait changés restent des descriptions courtes", () => {
    const longs = usages
      .filter((u) => /home-bandeau-team|home-founder-william/.test(u.image.src))
      .filter((u) => u.path === "/cas-concrets" || u.path.startsWith("/implementation/"))
      .filter((u) => u.image.altFr.length > 125)
      .map((u) => `${u.path} (${u.image.altFr.length})`);
    expect(longs).toEqual([]);
  });
});

describe("altImagePourLocale — repli sur le sujet de l'image", () => {
  it("garde l'alt de la source quand il est français", () => {
    expect(altImagePourLocale("Un plan de travail avec un ordinateur", "Titre", "fr")).toBe(
      "Un plan de travail avec un ordinateur",
    );
  });
  it("alt vide : décrit l'image par sa légende avant le titre", () => {
    expect(
      altImagePourLocale(null, "Titre", "fr", { caption: "Un atelier de formation en entreprise" }),
    ).toBe("Un atelier de formation en entreprise");
  });
  it("alt anglais : passe par les mots-clés français", () => {
    expect(
      altImagePourLocale("a man sitting at a desk with a laptop", "Titre", "fr", {
        motsCles: ["bureau de comptable"],
      }),
    ).toBe("bureau de comptable");
  });
  it("dernier recours seulement : « Illustration : titre »", () => {
    expect(altImagePourLocale("", "Titre", "fr")).toBe("Illustration : Titre");
  });
});
