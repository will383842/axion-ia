// @vitest-environment node
import { describe, expect, it } from "vitest";

import { SITE_URL, urlCarteParDefaut, urlOgParDefaut } from "@/lib/seo";
import { carteDuChemin, REGLES_PAR_CHEMIN } from "@/lib/seo/carte-par-chemin";
import { VERSION_CARTES_PAGE } from "@/lib/images/cache";
import { SCHEMAS } from "@/lib/images/regles";

const segments = (chemin: string): string[] => chemin.split("/").filter(Boolean);

describe("URL de la carte par défaut : déterministe, sans clé ni signature", () => {
  it("ne dépend d'aucune variable d'environnement", () => {
    const avant = process.env["IMAGES_SIGNATURE_CLE"];
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const sans = urlCarteParDefaut("/blog/mon-article");
    process.env["IMAGES_SIGNATURE_CLE"] = "une-cle-de-test-0123456789";
    expect(urlCarteParDefaut("/blog/mon-article")).toBe(sans);
    if (avant === undefined) delete process.env["IMAGES_SIGNATURE_CLE"];
    else process.env["IMAGES_SIGNATURE_CLE"] = avant;
    expect(sans).toBe(`${SITE_URL}/api/og/carte/page/blog/mon-article?v=${VERSION_CARTES_PAGE}`);
    expect(sans).not.toMatch(/[?&](s|d)=/);
  });

  it("accueil, barre finale et ancre", () => {
    expect(urlCarteParDefaut("/")).toBe(`${SITE_URL}/api/og/carte/page?v=${VERSION_CARTES_PAGE}`);
    expect(urlCarteParDefaut("/audit/")).toContain("/api/og/carte/page/audit?v=");
    expect(urlCarteParDefaut("/audit?x=1#a")).toContain("/api/og/carte/page/audit?v=");
  });

  it("urlOgParDefaut : avec path la carte du système, sans path l'ancienne /api/og", () => {
    expect(urlOgParDefaut({ title: "T" })).toBe(`${SITE_URL}/api/og?title=T`);
    expect(urlOgParDefaut({ title: "T", path: "/" })).toContain("/api/og/carte/page");
  });
});

describe("rôle et titre résolus côté serveur", () => {
  it.each([
    ["/", "marque"],
    ["/audit", "service"],
    ["/interventions/essentielle", "service"],
    ["/blog/mon-article", "article"],
    ["/tarifs", "offre"],
    ["/equipe", "hub-equipe"],
    ["/equipe/une-personne", "hub-equipe"],
    ["/carrieres", "rejoindre"],
  ])("%s → %s", (chemin, role) => {
    const c = carteDuChemin(segments(chemin));
    expect(c.reconnu).toBe(true);
    expect(c.role).toBe(role);
    expect(SCHEMAS[c.role].safeParse(c.donnees).success).toBe(true);
  });

  it("chemin inconnu, segment suspect ou trop profond : carte neutre non reconnue", () => {
    for (const chemin of ["/inconnue", "/blog/../x", "/blog/%20a", "/a/b/c/d/e/f/g"]) {
      const c = carteDuChemin(segments(chemin));
      expect(c).toMatchObject({ role: "marque", reconnu: false });
    }
  });

  it("ville : le nom vient des données du site, jamais du slug", () => {
    const c = carteDuChemin(segments("/implantations/auvergne-rhone-alpes/saint-etienne"));
    expect(c.role).toBe("ville");
    expect((c.donnees as { ville: string }).ville).toBe("Saint-Étienne");
    const l = carteDuChemin(segments("/implantations/occitanie/l-isle-jourdain"));
    expect((l.donnees as { ville: string }).ville).toMatch(/^L'Isle/);
  });

  it("ville inconnue ou page de région : carte de service, jamais de nom fabriqué", () => {
    for (const chemin of [
      "/implantations/occitanie/ville-qui-n-existe-pas",
      "/implantations/occitanie",
      "/implantations",
    ]) {
      const c = carteDuChemin(segments(chemin));
      expect(c.role).toBe("service");
      expect(JSON.stringify(c.donnees)).not.toMatch(/n existe|qui-n/i);
    }
  });

  it("aucun mot « réseau » ni prix dans les titres de la table", () => {
    const t = JSON.stringify(REGLES_PAR_CHEMIN);
    expect(t).not.toMatch(/r[ée]seau/i);
    expect(t).not.toMatch(/\d\s?(€|eur)/i);
  });
});
