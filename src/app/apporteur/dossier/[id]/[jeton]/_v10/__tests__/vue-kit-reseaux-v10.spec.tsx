// « Mon kit réseaux », nouvel espace : une carte par réseau, puis le détail d'un réseau. Données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { kitDe } from "@/features/apporteurs-reseau/supports/reseaux";

import { VueKitReseauxV10 } from "../VueKitReseauxV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ctx = { mode: "apporteur", id: ID, jeton: "j", base: `/apporteur/dossier/${ID}/j` } as const;
const kit = kitDe({
  dossierId: ID,
  prenom: "Lea",
  nomAffiche: "Lea Marchand",
  accord: "f",
  slug: "lea-m",
  jetonPhoto: null,
  palette: "collaboratrice",
  secteurs: [],
  lieu: null,
  lieuCourt: null,
  intitule: null,
  nom: "Lea",
  url: "https://axion-ia.com/fr/equipe/lea-m",
  urlCourte: "axion-ia.com/fr/equipe/lea-m",
} as Parameters<typeof kitDe>[0]);
const rendre = (p: Partial<Parameters<typeof VueKitReseauxV10>[0]> = {}) =>
  renderToStaticMarkup(<VueKitReseauxV10 ctx={ctx} kit={kit} {...p} />);

describe("kit réseaux, nouvel espace", () => {
  it("accueil : une carte par réseau montré, les outils, la photo, le prompt", () => {
    const html = rendre();
    for (const c of ["linkedin", "facebook", "instagram", "tiktok"])
      expect(html).toContain(`${ctx.base}/supports/kit-reseaux?reseau=${c}`);
    expect(html).not.toContain("google-business");
    expect(html).toContain(`href="${ctx.base}/outils"`);
    expect(html).toContain(`href="${ctx.base}/photo"`);
    expect(html).toContain("data-prompt-photo");
    expect(html).not.toContain("data-visuels-reseaux");
    // Les vraies images de la personne sur chaque carte, jamais une image qui attend sa photo.
    expect(html.match(/data-apercus-reseau/g)?.length).toBeGreaterThan(0);
    expect(html).toContain("?apercu=1");
    expect(html).not.toContain("data-sans-photo");
  });

  it("un réseau : ses images, ses étapes, ses textes, le retour", () => {
    const html = rendre({ reseauDemande: "facebook" });
    expect(html).toContain(`${ctx.base}/supports/kit-reseaux/facebook/`);
    expect(html).not.toContain(`${ctx.base}/supports/kit-reseaux/linkedin/`);
    expect(html).toContain('data-reseau-detail="facebook"');
    expect(html).toContain("data-lien-page");
    expect(html).toContain("Tous mes réseaux");
  });

  it("sans kit : la raison est dite ; réseau inconnu : l'accueil", () => {
    expect(rendre({ kit: null, raison: "sans-accord" })).toContain('data-pas-de-kit="sans-accord"');
    expect(rendre({ reseauDemande: "myspace" })).toContain("?reseau=tiktok");
  });

  it("sans page : l'invitation, et un lien discret après un refus", () => {
    expect(rendre({ sansPage: { refus: false } })).toContain('data-kit-sans-page="invitation"');
    expect(rendre({ sansPage: { refus: true } })).toContain('data-kit-sans-page="refus"');
  });

  it("aucun texte sous 18 px", () => {
    for (const html of [rendre(), rendre({ reseauDemande: "tiktok" })])
      for (const m of html.matchAll(/text-\[(\d+)px\]/g))
        expect(Number(m[1])).toBeGreaterThanOrEqual(18);
  });
});
