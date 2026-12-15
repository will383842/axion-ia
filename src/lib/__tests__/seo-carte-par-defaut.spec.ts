// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { lireUrlImage } from "@/lib/images";
import { ROLE_PAR_CHEMIN, SITE_URL, urlCarteParDefaut, urlOgParDefaut } from "@/lib/seo";

const CLE = "cle-de-test-0123456789";
let avant: string | undefined;
beforeEach(() => {
  avant = process.env["IMAGES_SIGNATURE_CLE"];
  process.env["IMAGES_SIGNATURE_CLE"] = CLE;
});
afterEach(() => {
  if (avant === undefined) delete process.env["IMAGES_SIGNATURE_CLE"];
  else process.env["IMAGES_SIGNATURE_CLE"] = avant;
});

function lire(url: string) {
  const u = new URL(url);
  expect(u.origin).toBe(SITE_URL);
  expect(u.pathname.startsWith("/api/og/carte/")).toBe(true);
  return lireUrlImage(u.pathname.split("/").pop()!, u.searchParams);
}

describe("carte par défaut par chemin", () => {
  it.each([
    ["/", "Axion-IA.com", "marque"],
    ["/interventions/essentielle", "Intervention essentielle", "service"],
    ["/blog/mon-article", "Trois usages de l'IA · Axion-IA", "article"],
    ["/implantations/auvergne-rhone-alpes/lyon", "Lyon", "ville"],
    ["/tarifs", "Nos offres", "offre"],
    ["/equipe", "Notre équipe", "hub-equipe"],
    ["/carrieres", "Rejoindre", "rejoindre"],
    ["/inconnue", "Une page", "marque"],
  ])("%s → %s", (path, title, role) => {
    const lu = lire(urlCarteParDefaut({ path, title }));
    expect(lu.repli).toBe(false);
    expect(lu.role).toBe(role);
  });

  it("titre trop long : coupé à 8 mots, suffixe de marque retiré", () => {
    const lu = lire(
      urlCarteParDefaut({
        path: "/blog/x",
        title: "un deux trois quatre cinq six sept huit neuf dix · Axion-IA",
      }),
    );
    expect((lu.donnees as { titre: string }).titre).toBe("un deux trois quatre cinq six sept huit");
  });

  it("mot interdit : carte marque neutre", () => {
    const lu = lire(urlCarteParDefaut({ path: "/blog/x", title: "Notre réseau d'experts" }));
    expect(lu.role).toBe("marque");
    expect(lu.donnees).toEqual({});
  });

  it("prix dans le titre : carte marque neutre", () => {
    const lu = lire(urlCarteParDefaut({ path: "/tarifs", title: "Audit à 990 €" }));
    expect(lu.role).toBe("marque");
  });

  it("sans clé de signature : carte neutre, jamais d'erreur", () => {
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const url = urlCarteParDefaut({ path: "/blog/x", title: "Un titre" });
    expect(url).toMatch(/\/api\/og\/carte\/marque\?v=/);
  });

  it("signature falsifiée : repli neutre", () => {
    const u = new URL(urlCarteParDefaut({ path: "/blog/x", title: "Un titre" }));
    u.searchParams.set("s", "faux");
    expect(lireUrlImage("article", u.searchParams).repli).toBe(true);
  });

  it("urlOgParDefaut sans path garde l'ancienne carte /api/og", () => {
    expect(urlOgParDefaut({ title: "T" })).toBe(`${SITE_URL}/api/og?title=T`);
    expect(urlOgParDefaut({ title: "T", path: "/" })).toContain("/api/og/carte/");
  });

  it("aucun mot « réseau » dans la table", () => {
    expect(JSON.stringify(ROLE_PAR_CHEMIN)).not.toMatch(/r[ée]seau/i);
  });
});
