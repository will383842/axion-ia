import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { GET as planImagesServices } from "@/app/sitemap-images-services.xml/route";
import sitemap from "@/app/sitemap";
import { AUDIT_TIERS_META } from "@/content/audit-taxonomy";
import { BOOKING_CATALOG } from "@/content/booking-catalog";
import { routing } from "@/i18n/routing";
import { mapEnToFr } from "@/lib/i18n/en-to-fr-redirect";
import { resolveOfferUrl } from "@/lib/offer-url";
import { SLUGS_AUDIT_RETIRES, redirectionAuditRetire } from "@/lib/refonte/audit-retires";
import { ROUTES } from "@/lib/routes";

import { HUB, ORDRE_NIVEAUX } from "../_v2027/contenu-2027";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const RETIREE = /audit\/strateg(?:ique|ic)-eti/;

describe("redirectionAuditRetire : jamais de 404 pour la page d'audit retirée", () => {
  it("va à la page Audit de la même langue ; sans langue, à la page française", () => {
    for (const slug of SLUGS_AUDIT_RETIRES) {
      expect(redirectionAuditRetire(`/fr/audit/${slug}`)).toBe("/fr/audit");
      expect(redirectionAuditRetire(`/fr/audit/${slug}/`)).toBe("/fr/audit");
      expect(redirectionAuditRetire(`/en/audit/${slug}`)).toBe("/en/audit");
      expect(redirectionAuditRetire(`/audit/${slug}`)).toBe("/fr/audit");
    }
  });

  it("ne touche ni une page vivante, ni une adresse inconnue, ni une autre route", () => {
    for (const c of ORDRE_NIVEAUX) expect(redirectionAuditRetire(`/fr/audit/${c}`)).toBeNull();
    expect(redirectionAuditRetire("/fr/audit")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/demande")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/jamais-existe")).toBeNull();
    expect(redirectionAuditRetire("/fr/audit/strategique-eti/x")).toBeNull();
    expect(redirectionAuditRetire("/fr/blog/strategique-eti")).toBeNull();
  });

  it("un seul saut : la cible n'est pas elle-même redirigée, et l'anglais va droit à /fr/audit", () => {
    expect(redirectionAuditRetire("/fr/audit")).toBeNull();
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

describe("la page retirée n'est plus présentée nulle part", () => {
  it("ni route déclarée, ni fichier de page, ni entrée de ROUTES", () => {
    expect(Object.keys(routing.pathnames)).not.toContain("/audit/strategique-eti");
    expect(Object.values(ROUTES).filter((r) => RETIREE.test(String(r)))).toEqual([]);
    expect(existsSync(join(process.cwd(), "src/app/[locale]/audit/strategique-eti/page.tsx"))).toBe(
      false,
    );
  });

  it("absente des plans de site (pages et images), où /fr/audit reste", async () => {
    const pages = (await sitemap({ id: Promise.resolve("pages") })).map((e) => e.url);
    expect(pages.some((u) => u.endsWith("/fr/audit"))).toBe(true);
    expect(pages.filter((u) => RETIREE.test(u))).toEqual([]);
    const images = await planImagesServices().text();
    expect(images).toContain("/fr/audit</loc>");
    expect(images).not.toMatch(RETIREE);
  });

  it("absente des menus, du pied et des cartes de la page Audit", () => {
    for (const f of [
      "src/components/nav/prestations-nav.ts",
      "src/components/nav/Header.tsx",
      "src/components/nav/Footer.tsx",
      "src/components/nav/v2027/nav-registre.ts",
      "src/components/nav/v2027/HeaderV2027.tsx",
      "src/components/nav/v2027/FooterV2027.tsx",
      "src/components/services/audit/AuditAudience.tsx",
      "src/components/sections/AuditDetailPage.tsx",
      "src/app/[locale]/audit/_v2027/Corps.tsx",
    ])
      expect(lire(f), f).not.toMatch(/audit\/strateg(?:ique|ic)-eti|"audit-strategique-eti"/);
    expect(JSON.stringify(HUB)).not.toMatch(RETIREE);
    expect(HUB.niveaux.cartes).toHaveLength(ORDRE_NIVEAUX.length);
    expect(AUDIT_TIERS_META.map((t) => t.pathFr).filter((p) => RETIREE.test(p))).toEqual([]);
  });

  it("les liens d'offre qui y menaient vont à /audit", () => {
    expect(resolveOfferUrl("audit-strategique-eti")).toBe("/fr/audit");
    expect(JSON.stringify(BOOKING_CATALOG)).not.toMatch(RETIREE);
  });
});
