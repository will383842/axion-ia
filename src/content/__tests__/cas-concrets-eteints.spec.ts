/**
 * LES CAS CONCRETS SONT ÉTEINTS (2026-11-08, audit d'harmonie, retrait juridique).
 *
 * Les 5 cas de `case-studies.ts` sont inventés et présentés comme « réellement
 * livrés ». Tant que `CAS_CONCRETS_AFFICHES` est `false` :
 *  - leurs pages sont redirigées en 301 vers /fr/methodologie (flux RSS compris) ; depuis la refonte 2027 (clé
 *    « cas-concrets » allumée), `/fr/cas-concrets` est le NOUVEAU hub, seules les anciennes adresses redirigent ;
 *  - plus aucun lien (en-tête, pied, menu Ressources) ;
 *  - ni sitemap `cas-concrets` ni ligne dans `llms.txt` / `llms-full.txt`.
 * Le contenu n'est pas effacé.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CAS_CONCRETS_AFFICHES } from "@/content/preuves-sociales";
import { CASE_STUDIES } from "@/content/case-studies";
import { tousLesCas } from "@/lib/cas-concrets/chargeur";
import {
  SLUGS_ANCIENS_CAS,
  redirectionsAnciensCasConcrets,
} from "@/lib/redirections/anciens-cas-concrets";

const RACINE = path.resolve(__dirname, "../../..");
const lire = (p: string) => readFileSync(path.join(RACINE, p), "utf8");

describe("cas concrets éteints", () => {
  it("l'interrupteur est à false", () => {
    expect(CAS_CONCRETS_AFFICHES).toBe(false);
  });

  it("le contenu n'est PAS effacé", () => {
    expect(CASE_STUDIES.length).toBeGreaterThan(0);
  });

  it.each([
    "src/app/[locale]/cas-concrets/page.tsx",
    "src/app/[locale]/cas-concrets/[slug]/page.tsx",
    "src/app/[locale]/cas-concrets/secteur/[slug]/page.tsx",
    "src/app/[locale]/cas-concrets/feed.xml/route.ts",
  ])("%s est gardé par l'interrupteur", (fichier) => {
    const src = lire(fichier);
    expect(src).toContain("CAS_CONCRETS_AFFICHES");
    expect(src).toMatch(/if \(!CAS_CONCRETS_AFFICHES\)/);
  });

  it.each([
    // L'en-tête ne porte plus de lien « Cas concrets » depuis la refonte du
    // 2026-11-11 (« Ressources » est passé au pied de page) : seul le pied lit
    // l'interrupteur.
    "src/components/nav/Footer.tsx",
    "src/app/sitemap.ts",
    "src/app/_llms/llms-txt-court.ts",
    "src/app/llms-full.txt/route.ts",
    "src/app/api/markdown/[type]/[slug]/route.ts",
    "src/content/press.ts",
    "src/content/faq-resources.ts",
    "src/lib/email/templates/implementation-confirmed.tsx",
  ])("%s lit l'interrupteur", (fichier) => {
    expect(lire(fichier)).toContain("CAS_CONCRETS_AFFICHES");
  });

  it("aucun lien /cas-concrets ne reste en dur dans les pages publiques hors garde", () => {
    // Les pages d'implémentation, l'accueil, 404/erreur, méthodologie, confirmation
    // et le profil fondateur ne doivent plus mener vers une page en 404.
    for (const fichier of [
      "src/app/[locale]/page.tsx",
      "src/app/[locale]/not-found.tsx",
      "src/app/[locale]/error.tsx",
      "src/app/[locale]/methodologie/page.tsx",
      "src/app/[locale]/confirmation/page.tsx",
      "src/components/sections/ProductPageTemplate.tsx",
    ]) {
      const src = lire(fichier);
      const lignes = src.split("\n");
      lignes.forEach((l, i) => {
        if (!l.includes("/cas-concrets")) return;
        // une occurrence n'est tolérée que dans le même bloc (±12 lignes) qu'un `CAS_CONCRETS_AFFICHES ?`
        const bloc = lignes.slice(Math.max(0, i - 12), i + 13).join("\n");
        expect(bloc, `${fichier}:${i + 1} : ${l.trim()}`).toMatch(/CAS_CONCRETS_AFFICHES\s*\?/);
      });
    }
  });

  it("les anciennes adresses redirigent en 301 vers /fr/methodologie, le nouveau hub reste joignable", async () => {
    const config = (await import("../../../next.config")).default as {
      redirects?: () => Promise<
        { source: string; destination: string; statusCode?: number; permanent?: boolean }[]
      >;
    };
    const regles = (await config.redirects?.()) ?? [];
    for (const source of [
      ...CASE_STUDIES.map((c) => `/fr/cas-concrets/${c.slug}`),
      "/fr/cas-concrets/secteur/:path*",
      "/fr/cas-concrets/feed.xml",
    ]) {
      const r = regles.find((x) => x.source === source);
      expect(r, source).toBeDefined();
      expect(r?.destination).toBe("/fr/methodologie");
      expect(r?.statusCode).toBe(301);
    }
    // Les adresses anglaises mènent au nouveau hub : cette règle passe avant `mapEnToFr`.
    const anglais = regles.filter((x) => x.source === "/en/case-studies/:path*");
    expect(anglais).toHaveLength(1);
    expect(anglais[0]?.destination).toBe("/fr/cas-concrets");
    expect(anglais[0]?.statusCode).toBe(301);
    // Clé « cas-concrets » allumée (refonte 2027) : ces deux règles masqueraient le hub et les nouveaux cas.
    const sources = regles.map((r) => r.source);
    expect(sources).not.toContain("/fr/cas-concrets");
    expect(sources).not.toContain("/fr/cas-concrets/:path+");
  });

  it("clé de la refonte éteinte : tout /fr/cas-concrets repart vers /fr/methodologie", () => {
    const regles = redirectionsAnciensCasConcrets(false);
    expect(regles.map((r) => r.source)).toEqual([
      "/fr/cas-concrets",
      "/fr/cas-concrets/:path+",
      "/en/case-studies/:path*",
    ]);
    for (const r of regles) {
      expect(r.destination).toBe("/fr/methodologie");
      expect(r.statusCode).toBe(301);
    }
  });

  it("aucun nouveau cas du catalogue ne porte l'adresse d'un ancien cas", () => {
    const nouveaux = new Set(tousLesCas().map((c) => c.slug));
    expect([...SLUGS_ANCIENS_CAS].sort()).toEqual(CASE_STUDIES.map((c) => c.slug).sort());
    for (const s of SLUGS_ANCIENS_CAS) expect(nouveaux.has(s), s).toBe(false);
  });

  it("la bascule EN → FR mène au nouveau hub, comme la règle de redirection", async () => {
    const { mapEnToFr } = await import("@/lib/i18n/en-to-fr-redirect");
    for (const chemin of [
      "/en/case-studies",
      "/en/case-studies/x",
      "/en/case-studies/industry/y",
    ]) {
      expect(mapEnToFr(chemin)).toBe("/fr/cas-concrets");
    }
  });
});
