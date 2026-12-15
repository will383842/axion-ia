// Les VISUELS se voient tout de suite : sur « Mes supports », la bannière (ou publication) et la photo de profil de
// chaque réseau (Facebook, Instagram, LinkedIn, TikTok seulement), chacune avec son bouton « Télécharger » ; sur
// « Mon kit réseaux », toutes les images avant tout texte replié. Images légères (aperçu WebP, `loading="lazy"`,
// `width`/`height` posés), jamais plus larges que l'écran. Console : aperçus par la route console, aucun lien de
// téléchargement, aucun jeton. Une miniature par fiche du catalogue, légère. Données fictives.
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { CATALOGUE_FICHES } from "@/features/apporteurs-reseau/supports/catalogue";
import { cheminMiniature } from "@/features/apporteurs-reseau/supports/miniatures";
import { kitDe, type PersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";

import { VueKitReseaux } from "../VueKitReseaux";
import { VueMesSupports } from "../VueMesSupports";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton-valide",
  base: `/apporteur/dossier/${ID}/jeton-valide`,
} as const;
const console_ = {
  mode: "console",
  id: ID,
  base: `/fr/admin-x/apporteurs/${ID}/espace`,
} as const;

const PERSONNE: PersonneKit = {
  slug: "camille-exemple",
  nom: "Camille",
  accord: "f",
  palette: "defaut",
  lieu: null,
  lieuCourt: null,
  intitule: null,
  secteurs: [],
  url: "https://axion-ia.com/fr/equipe/camille-exemple",
  urlCourte: "axion-ia.com/fr/equipe/camille-exemple",
  jetonPhoto: "jeton-photo",
  metier: null,
  codeDep: null,
  pointVille: null,
};
// Même avec la fiche Google passée, l'écran ne la montre jamais (décision de Will : Google Business éteint).
const KIT = kitDe(PERSONNE, { fiche: "https://g.page/x", avis: "" });

describe("Mes supports : les visuels réseaux tout de suite", () => {
  const html = renderToStaticMarkup(
    <VueMesSupports ctx={apporteur} q="" carte={<p>CARTE</p>} kitReseaux kit={KIT} />,
  );
  const kit = html.slice(html.indexOf("data-kit-visuels"), html.indexOf('id="imprimer"'));

  it("Facebook, Instagram, LinkedIn, TikTok seulement : ni Google Business ni YouTube", () => {
    const reseaux = [...kit.matchAll(/data-reseau="([^"]+)"/g)].map((m) => m[1]);
    expect(reseaux).toEqual(["facebook", "instagram", "linkedin", "tiktok"]);
    expect(html).not.toMatch(/google|youtube/i);
  });

  it("chaque réseau : bannière (ou publication) et photo de profil, chacune avec « Télécharger »", () => {
    for (const r of ["facebook", "linkedin"]) {
      const bloc = new RegExp(`data-reseau="${r}"[\\s\\S]*?</section>`).exec(kit)?.[0] ?? "";
      const principal = r === "facebook" ? "couverture" : "banniere";
      expect(bloc).toContain(`data-visuel="${principal}"`);
      expect(bloc).toContain('data-visuel="photo-profil"');
      expect(bloc).toContain(
        `href="${apporteur.base}/supports/kit-reseaux/${r}/${principal}/png?dl=1"`,
      );
      expect(bloc).toContain(
        `href="${apporteur.base}/supports/kit-reseaux/${r}/photo-profil/png?dl=1"`,
      );
    }
    for (const r of ["instagram", "tiktok"]) {
      const bloc = new RegExp(`data-reseau="${r}"[\\s\\S]*?</section>`).exec(kit)?.[0] ?? "";
      expect(bloc).toContain('data-visuel="publication-epinglee"');
      expect(bloc).toContain('data-visuel="photo-profil"');
    }
    expect(kit.match(/data-telecharger-visuel=/g)?.length).toBe(8);
  });

  it("images légères : aperçu WebP réduit, chargé à la demande, dimensions posées, jamais plus large que l'écran", () => {
    const imgs = kit.match(/<img[^>]*>/g) ?? [];
    expect(imgs.length).toBe(8);
    for (const img of imgs) {
      expect(img).toContain('loading="lazy"');
      expect(img).toMatch(/width="\d+"/);
      expect(img).toMatch(/height="\d+"/);
      expect(img).toMatch(/src="[^"]*\/png\?apercu=1"/);
    }
    // Le cadre : de la bonne taille d'emblée (rapport posé), « Préparation… » et aria-busy le temps du chargement,
    // jamais plus large que l'écran.
    const cadres = kit.match(/<div[^>]*data-cadre-apercu="prepare"[^>]*>/g) ?? [];
    expect(cadres.length).toBe(8);
    for (const c of cadres) {
      expect(c).toContain('aria-busy="true"');
      expect(c).toMatch(/aspect-ratio:\s*\d+ \/ \d+/);
      expect(c).toContain("max-w-full");
    }
    expect(kit.match(/Préparation…/g)?.length).toBe(8);
    // Couverture Facebook 1640 × 924 → aperçu 960 × 541 : même rapport.
    expect(kit).toMatch(/facebook\/couverture\/png\?apercu=1"[^>]*width="960"[^>]*height="541"/);
  });

  it("la carte puis le kit, après les fiches ; conseils repliés tout en bas", () => {
    const iFiche = html.indexOf("data-miniature=");
    const iCarte = html.indexOf("data-ma-carte");
    const iKit = html.indexOf("data-kit-visuels");
    const iConseils = html.indexOf('id="imprimer"');
    expect(iFiche).toBeGreaterThan(-1);
    expect(iFiche).toBeLessThan(iCarte);
    expect(iCarte).toBeLessThan(iKit);
    expect(iKit).toBeLessThan(iConseils);
  });

  it("console : les mêmes visuels par la route console, aucun lien de téléchargement ni jeton", () => {
    const c = renderToStaticMarkup(
      <VueMesSupports ctx={console_} q="" carte={<p>CARTE</p>} kitReseaux kit={KIT} />,
    );
    expect(c).toContain(`src="/fr/admin-x/apporteurs/${ID}/kit-apercu/facebook/couverture"`);
    expect(c).not.toContain("/png");
    expect(c).not.toContain("jeton");
    expect(c).not.toContain("/pdf");
    // Les miniatures des fiches restent visibles en console.
    expect(c).toContain('data-miniature="services"');
  });

  it("sans kit : la raison courte à la place des visuels", () => {
    const sans = renderToStaticMarkup(
      <VueMesSupports
        ctx={apporteur}
        q=""
        carte={null}
        kitReseaux
        kit={null}
        kitRaison="page-hors-ligne"
      />,
    );
    expect(sans).toContain('data-pas-de-kit="page-hors-ligne"');
  });
});

describe("Mon kit réseaux : toutes les images d'abord, étapes et textes repliés", () => {
  const html = renderToStaticMarkup(<VueKitReseaux ctx={apporteur} kit={KIT} />);

  it("aucun onglet à ouvrir : les images de tous les réseaux sont là, avant le premier repli", () => {
    expect(html).not.toContain("data-onglet=");
    const premierRepli = html.indexOf("<details");
    for (const r of ["facebook", "instagram", "linkedin", "tiktok"]) {
      const i = html.indexOf(`data-reseau="${r}"`);
      expect(i, r).toBeGreaterThan(-1);
      expect(i).toBeLessThan(premierRepli);
    }
    expect(html).toContain('data-visuel="a-la-une-moi"');
    expect(html).not.toMatch(/google|youtube/i);
  });

  it("étapes et textes à copier : un repli par réseau, le réseau demandé ouvert", () => {
    const ouvert = renderToStaticMarkup(
      <VueKitReseaux ctx={apporteur} kit={KIT} reseauDemande="linkedin" />,
    );
    expect(ouvert).toMatch(/<details[^>]*open=""[^>]*data-detail-reseau="linkedin"/);
    expect(ouvert.match(/data-detail-reseau=/g)?.length).toBe(4);
  });
});

describe("miniatures des fiches", () => {
  it("une miniature par fiche du catalogue, légère (< 100 Ko)", () => {
    for (const f of CATALOGUE_FICHES) {
      const fichier = join(process.cwd(), "public", cheminMiniature(f.cle));
      expect(existsSync(fichier), f.cle).toBe(true);
      expect(statSync(fichier).size, f.cle).toBeLessThan(100 * 1024);
    }
  });
});
