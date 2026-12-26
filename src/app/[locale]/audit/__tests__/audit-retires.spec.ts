import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { routing } from "@/i18n/routing";
import { mapEnToFr } from "@/lib/i18n/en-to-fr-redirect";
import { SLUGS_AUDIT_RETIRES, redirectionAuditRetire } from "@/lib/refonte/audit-retires";

import { HUB, NIVEAUX, ORDRE_NIVEAUX } from "../_v2027/contenu-2027";

const RACINE = process.cwd();
const lire = (f: string) => readFileSync(join(RACINE, f), "utf8");

describe("redirectionAuditRetire : jamais de 404 pour un niveau d'audit retiré", () => {
  it("la page retirée va à la page de l'audit de la même langue", () => {
    expect(redirectionAuditRetire("/fr/audit/strategique-eti")).toBe("/fr/audit");
    expect(redirectionAuditRetire("/fr/audit/strategique-eti/")).toBe("/fr/audit");
    expect(redirectionAuditRetire("/en/audit/strategique-eti")).toBe("/en/audit");
    expect(redirectionAuditRetire("/en/audit/strategic-eti")).toBe("/en/audit");
  });

  it("ne touche ni une page vivante, ni une adresse inconnue, ni une autre route", () => {
    for (const cle of ORDRE_NIVEAUX) {
      expect(redirectionAuditRetire(`/fr${NIVEAUX[cle].chemin}`)).toBeNull();
    }
    expect(redirectionAuditRetire("/fr/audit")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/demande")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/jamais-existe")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/strategique-eti/x")).toBeNull();
    expect(redirectionAuditRetire("/fr/blog/strategique-eti")).toBeNull();
  });

  it("langue anglaise désactivée : un seul saut vers /fr/audit", () => {
    expect(mapEnToFr("/en/audit")).toBe("/fr/audit");
    expect(mapEnToFr("/en/audit/strategic-eti")).toBe("/fr/audit");
  });

  it("proxy.ts rend un 301, avant la règle de la langue anglaise", () => {
    const proxy = lire("src/proxy.ts");
    const i = proxy.indexOf("redirectionAuditRetire(req.nextUrl.pathname)");
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(proxy.indexOf("// 0. EN locale disabled"));
    expect(proxy.slice(i, i + 400)).toMatch(/NextResponse\.redirect\([^;]+, 301\)/);
  });
});

describe("le niveau retiré n'est plus une page ni un lien", () => {
  it("plus de page sur disque, plus de route (donc plus d'adresse au sitemap)", () => {
    expect(existsSync(join(RACINE, "src/app/[locale]/audit/strategique-eti"))).toBe(false);
    for (const cle of Object.keys(routing.pathnames)) {
      for (const slug of SLUGS_AUDIT_RETIRES) expect(cle).not.toContain(slug);
    }
  });

  it("deux niveaux seulement : audit ciblé (un service), audit stratégique (plusieurs services)", () => {
    expect(ORDRE_NIVEAUX).toEqual(["cible", "strategique-pme"]);
    expect(HUB.niveaux.cartes.map((c) => c.nom)).toEqual(["Audit ciblé", "Audit stratégique"]);
    expect(HUB.niveaux.cartes.map((c) => c.pill)).toEqual(["Un service", "Plusieurs services"]);
  });

  it("aucun lien interne vers l'adresse retirée dans les fichiers qui rendent des liens", () => {
    for (const f of [
      "src/app/[locale]/audit/_v2027/contenu-2027.ts",
      "src/app/[locale]/audit/_v2027/Corps.tsx",
      "src/app/[locale]/plan-du-site/_v2027/contenu-2027.ts",
      "src/components/services/audit/AuditAudience.tsx",
      "src/content/booking-catalog.ts",
      "src/lib/offer-url.ts",
      "src/lib/routes.ts",
      "src/lib/seo/page-images.ts",
    ]) {
      expect(lire(f), f).not.toMatch(/\/audit\/strateg(ique|ic)-eti/);
    }
  });

  it("textes de la famille audit : ni « ETI » ni « grands groupes »", () => {
    for (const f of [
      "src/app/[locale]/audit/_v2027/contenu-2027.ts",
      "src/app/[locale]/audit/_v2027/Corps.tsx",
      "src/app/[locale]/audit/_v2027/jsonld-2027.ts",
    ]) {
      expect(lire(f), f).not.toMatch(/\bETI\b|grands? groupes?|taille intermédiaire/i);
    }
  });
});
