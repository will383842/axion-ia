/**
 * Famille « Implémentation, sous-pages » (grille qualité du 22/12) : douze gabarits, un corps et une feuille par page.
 * Verrouille : SEO égal ou meilleur que l'ancien gabarit commun (H1, JSON-LD, liens internes, FAQ, contenu visible),
 * une composition différente par page, couleurs par jetons seulement, aucun JavaScript client.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { lienResolu } from "../../../../../../../tests/unit/refonte/outils/liens";
import { FONCTIONS, faqFonction } from "../../contenu-2027";
import { FAQ_FONCTION, FAQ_TECHNO, FICHES_BRIQUES } from "../../contenu-briques-2027";
import { CorpsBrique2027 } from "../../CorpsBrique";
import { CorpsFonction2027 } from "../../CorpsFonction";
import { CorpsIndex2027 } from "../../CorpsIndex";
import { CorpsAgents2027 } from "../../../agents/_v2027/Corps";
import { CorpsChatbot2027 } from "../../../chatbot/_v2027/Corps";
import { CorpsCrmErp2027 } from "../../../crm-erp/_v2027/Corps";
import { CorpsDocuments2027 } from "../../../documents/_v2027/Corps";
import { CorpsIaCustom2027 } from "../../../ia-custom/_v2027/Corps";
import { CorpsIntegrations2027 } from "../../../integrations/_v2027/Corps";
import { CorpsNoCode2027 } from "../../../no-code/_v2027/Corps";
import { CorpsProcessus2027 } from "../../../processus/_v2027/Corps";
import { CorpsStructuration2027 } from "../../../structuration/_v2027/Corps";
import { CorpsParFonction2027 } from "../../../par-fonction/_v2027/Corps";
import { CorpsFonctionImp2027 } from "../../../par-fonction/[slug]/_v2027/Corps";
import { CorpsParTechno2027 } from "../../../par-techno/_v2027/Corps";

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const RACINE = resolve(__dirname, "../../../../../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const ROUTE = "src/app/[locale]/implementation";

const BRIQUES_2027: Record<string, () => ReactElement> = {
  chatbot: () => <CorpsChatbot2027 />,
  agents: () => <CorpsAgents2027 />,
  documents: () => <CorpsDocuments2027 />,
  structuration: () => <CorpsStructuration2027 />,
  "crm-erp": () => <CorpsCrmErp2027 />,
  integrations: () => <CorpsIntegrations2027 />,
  "no-code": () => <CorpsNoCode2027 />,
  processus: () => <CorpsProcessus2027 />,
  "ia-custom": () => <CorpsIaCustom2027 />,
};

interface Page {
  nom: string;
  /** Nom de la feuille propre : `implementation-<feuille>.css`. */
  feuille: string;
  dossier: string;
  html: string;
  ancien: string;
}

const pages: Page[] = [
  ...FICHES_BRIQUES.map((f) => ({
    nom: f.slug,
    feuille: f.slug,
    dossier: `${ROUTE}/${f.slug}`,
    html: renderToStaticMarkup(BRIQUES_2027[f.slug]?.() ?? <></>),
    ancien: renderToStaticMarkup(<CorpsBrique2027 slug={f.slug} />),
  })),
  {
    nom: "par-fonction",
    feuille: "par-fonction",
    dossier: `${ROUTE}/par-fonction`,
    html: renderToStaticMarkup(<CorpsParFonction2027 />),
    ancien: renderToStaticMarkup(<CorpsIndex2027 quel="fonction" />),
  },
  {
    nom: "par-techno",
    feuille: "par-techno",
    dossier: `${ROUTE}/par-techno`,
    html: renderToStaticMarkup(<CorpsParTechno2027 />),
    ancien: renderToStaticMarkup(<CorpsIndex2027 quel="techno" />),
  },
  ...FONCTIONS.map((f) => ({
    nom: `fonction ${f.slug}`,
    feuille: "fonction",
    dossier: `${ROUTE}/par-fonction/[slug]`,
    html: renderToStaticMarkup(<CorpsFonctionImp2027 slug={f.slug} />),
    ancien: renderToStaticMarkup(<CorpsFonction2027 slug={f.slug} />),
  })),
];

const decode = (x: string) =>
  x
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
const texteRendu = (html: string) =>
  decode(
    html
      .replace(/<script[\s\S]*?<\/script>/g, "\n")
      .replace(/<style[\s\S]*?<\/style>/g, "\n")
      .replace(/<[^>]+>/g, "\n"),
  );
/** Texte à plat, apostrophes et espaces normalisés (le rendu échappe « ' », les sources mêlent « ' » et « ’ »). */
const plat = (x: string) => x.replace(/'/g, "’").replace(/\s+/g, " ");
const aPlat = (html: string) => plat(texteRendu(html));
const h1 = (html: string) =>
  decode((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
const noeuds = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1] ?? "{}") as Record<string, unknown>)
    .flatMap((b) => (b["@graph"] as Array<Record<string, unknown>>) ?? [b])
    // L'affiche ajoutée à la page porte son propre `ImageObject` (essai `affiches-2027.spec.tsx`).
    .filter((n) => !String(n["contentUrl"] ?? "").includes("/images/affiches/"));
const liens = (html: string) =>
  new Set([...html.matchAll(/<a [^>]*href="(\/[^"]*)"/g)].map((m) => decode(m[1] ?? "")));

const INTERDITS_C2 = /qualiopi|certifi[ée]|garanti|offert|diagnostic\sia/i;
const AXION_SANS_COM = /Axion-IA(?!\.com)/;

describe("rendu des douze gabarits", () => {
  for (const p of pages) {
    it(`${p.nom} : un seul H1, marqueur 2027, deux feuilles (famille + la sienne), aucun interdit`, () => {
      expect(p.html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(p.html).toContain('id="hero-heading"');
      expect(p.html).toContain("data-en-bref");
      expect(p.html).toContain('data-refonte="2027"');
      expect(p.html).not.toContain("<main");
      expect(p.html).toContain("/refonte/pages/implementation-famille.css");
      expect(p.html).toContain(`/refonte/pages/implementation-${p.feuille}.css`);
      // indépendance : la feuille de la page mère n'est plus chargée par les sous-pages
      expect(p.html).not.toContain("/refonte/pages/mise-en-place.css");
      const t = texteRendu(p.html);
      expect(trouverInterdits(t)).toEqual([]);
      expect(t).not.toMatch(INTERDITS_C2);
      expect(t).not.toMatch(AXION_SANS_COM);
    });

    it(`${p.nom} : un seul bouton principal dans le héros, appel final, mention de rédaction`, () => {
      const hero = p.html.match(/<section class="imp-hero[\s\S]*?<\/section>/)?.[0] ?? "";
      expect(hero.match(/class="p27-btn/g)).toHaveLength(1);
      expect(hero).toContain('href="/fr/appel"');
      expect(hero).toContain("plausible-event-depuis=mise-en-place-");
      expect(p.html).not.toMatch(/\/appel\?depuis=/);
      expect(p.html).toContain('id="appel-final"');
      expect(p.html).toContain("avec l’aide d’une IA");
    });

    it(`${p.nom} : chaque lien interne est une page sur disque ou une redirection`, () => {
      for (const h of liens(p.html))
        expect(lienResolu(h.replace(/^\/fr(?=\/|$)/, "").replace(/[?#].*$/, "") || "/"), h).toBe(
          true,
        );
    });
  }
});

describe("SEO et GEO : égal ou meilleur que l'ancien gabarit", () => {
  for (const p of pages) {
    it(`${p.nom} : même H1, mêmes nœuds JSON-LD, aucun lien interne perdu`, () => {
      expect(h1(p.html)).toBe(h1(p.ancien));
      const nouveaux = noeuds(p.html).map((n) => JSON.stringify(n));
      for (const n of noeuds(p.ancien))
        expect(nouveaux, String(n["@type"])).toContain(JSON.stringify(n));
      expect(nouveaux).toHaveLength(noeuds(p.ancien).length);
      const mesLiens = liens(p.html);
      for (const l of liens(p.ancien)) expect(mesLiens.has(l), l).toBe(true);
    });

    it(`${p.nom} : FAQ visible = FAQPage, même ordre`, () => {
      const faq = noeuds(p.html).filter((n) => n["@type"] === "FAQPage");
      const visibles = [...p.html.matchAll(/<summary data-faq-q[^>]*>(.*?)<\/summary>/g)].map((m) =>
        decode(m[1] ?? ""),
      );
      expect(faq).toHaveLength(1);
      const questions = (faq[0] as unknown as { mainEntity: Array<{ name: string }> }).mainEntity;
      expect(questions.map((q) => q.name)).toEqual(visibles);
    });
  }

  for (const f of FICHES_BRIQUES) {
    it(`${f.slug} : En bref, 3 bénéfices, 4 étapes, exemple fictif et 4 réponses sont dans le texte servi`, () => {
      const t = aPlat(pages.find((p) => p.nom === f.slug)?.html ?? "");
      const attendus = [
        f.enBref,
        f.appui,
        f.intro,
        ...f.benefices.flatMap((b) => [b.titre, b.texte, b.public]),
        ...f.etapes.flatMap((e) => [e.titre, e.texte]),
        f.exemple.detail,
        f.exemple.texte,
        f.exemple.etat,
        "Exemple fictif",
        ...f.faq.flatMap((q) => [q.q, q.r]),
      ];
      for (const a of attendus) expect(t, a).toContain(plat(a));
    });
  }

  for (const f of FONCTIONS) {
    it(`fonction ${f.slug} : En bref, toutes les tâches, exemple fictif et réponses sont dans le texte servi`, () => {
      const html = pages.find((p) => p.nom === `fonction ${f.slug}`)?.html ?? "";
      const t = aPlat(html);
      const attendus = [
        f.enBref,
        f.appui,
        ...f.tuiles.flatMap((x) => [x.titre, x.texte, x.public]),
        f.exemple.detail,
        f.exemple.texte,
        "Exemple fictif",
        ...faqFonction(f).map((q) => q.q),
      ];
      for (const a of attendus) expect(t, a).toContain(plat(a));
      // les tâches ne sont plus rangées dans des <details> fermés (elles l'étaient dans l'ancien gabarit)
      expect(html).not.toContain('<details class="mp-card"');
      expect(html).toContain('href="/fr/demande-devis"');
    });
  }

  it("index : 8 fonctions et 9 briques liées, leurs deux FAQ entières", () => {
    const fo = pages.find((p) => p.nom === "par-fonction")?.html ?? "";
    expect(new Set(fo.match(/href="\/fr\/implementation\/par-fonction\/[a-z-]+"/g)).size).toBe(8);
    for (const q of FAQ_FONCTION) expect(aPlat(fo)).toContain(plat(q.r));
    const te = pages.find((p) => p.nom === "par-techno")?.html ?? "";
    for (const f of FICHES_BRIQUES) expect(te).toContain(`/fr/implementation/${f.slug}"`);
    for (const q of FAQ_TECHNO) expect(aPlat(te)).toContain(plat(q.r));
  });

  it("slug inconnu : 404", () => {
    expect(() => renderToStaticMarkup(<CorpsFonctionImp2027 slug="inconnue" />)).toThrow(
      "NEXT_NOT_FOUND",
    );
  });
});

describe("une page = une composition à elle", () => {
  const briques = pages.filter((p) => FICHES_BRIQUES.some((f) => f.slug === p.nom));
  /** Signature de composition : sens du héros, suite des bandes (fonds), variantes de cartes et d'étapes, raccords. */
  const signature = (html: string) =>
    [
      html.match(/imp-hero--[a-z-]+/)?.[0],
      ...[...html.matchAll(/class="(p27-sec[^"]*)"/g)].map((m) => m[1]),
      ...[...html.matchAll(/imp-(?:cartes|etapes)--[a-z]+/g)].map((m) => m[0]),
      (html.match(/imp-raccord/g) ?? []).length,
    ].join("|");

  it("les neuf fiches brique ont neuf compositions différentes", () => {
    expect(new Set(briques.map((p) => signature(p.html))).size).toBe(briques.length);
  });

  it("le visuel du héros n'est jamais celui de la page voisine, ni l'image commune de l'ancienne famille", () => {
    const visuels = [...briques, ...pages.filter((p) => p.nom.startsWith("par-"))].map((p) => {
      expect(p.html).not.toContain("carte-mise-en-place.svg");
      const v = p.html.match(/<div class="imp-hero-v">([\s\S]*?)<\/section>/)?.[1] ?? "";
      expect(v.length, p.nom).toBeGreaterThan(200);
      // structure seule (balises et classes), sans le texte
      return (v.match(/<[a-z]+[^>]*class="[^"]*"/g) ?? []).join("");
    });
    expect(new Set(visuels).size).toBe(visuels.length);
  });
});

describe("sources et feuilles", () => {
  const dossiers = [...new Set(pages.map((p) => p.dossier))];
  const feuilles = ["famille", ...new Set(pages.map((p) => p.feuille))];

  for (const d of dossiers) {
    it(`${d} : corps propre, aucun « use client », interrupteur lu et import dynamique seulement`, () => {
      const v = `${d}/_v2027`;
      expect(existsSync(resolve(RACINE, v, "Corps.tsx"))).toBe(true);
      for (const f of readdirSync(resolve(RACINE, v)).filter((x) => /\.tsx?$/.test(x))) {
        const src = lire(`${v}/${f}`);
        expect(src).not.toMatch(/["']use client["']/);
        expect(trouverInterdits(sansCommentaires(src))).toEqual([]);
        expect(sansCommentaires(src)).not.toMatch(/#[0-9a-fA-F]{6}\b|rgba?\(/);
      }
      const page = sansCommentaires(lire(`${d}/page.tsx`));
      expect(page).toMatch(/pageNouvelle\("mise-en-place-(?:brique|index|fonction)"/);
      expect(page).toContain('await import("./_v2027/Corps")');
      expect(page).not.toMatch(/^import .*_v2027/m);
    });
  }

  it("le kit de la famille : aucun « use client », aucune couleur en dur", () => {
    for (const f of ["kit.tsx", "brique.tsx"]) {
      const src = lire(`${ROUTE}/_v2027/famille/${f}`);
      expect(src).not.toMatch(/["']use client["']/);
      expect(sansCommentaires(src)).not.toMatch(/#[0-9a-fA-F]{6}\b|rgba?\(/);
    }
  });

  for (const nom of feuilles) {
    const css = lire(`public/refonte/pages/implementation-${nom}.css`);
    const sans = css.replace(/\/\*[\s\S]*?\*\//g, "");
    it(`implementation-${nom}.css : jetons seulement, tout sous .p27, texte ≥ 16 px, petite`, () => {
      expect(sans).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
      for (const m of sans.matchAll(/var\(--color-([a-z0-9-]+)/g))
        expect(JETONS.has(m[1] ?? ""), `--color-${m[1]}`).toBe(true);
      expect(sans).not.toMatch(/var\(--color-primary/);
      const sel = [...sans.matchAll(/(?:^|[}\n{])\s*([^@{}\n][^{}]*)\{/g)].map((m) => m[1] ?? "");
      for (const liste of sel)
        for (const x of liste.split(",").filter((y) => !/^\s*(?:from|to|\d+%)\s*$/.test(y)))
          expect(x.trim().startsWith(".p27"), x).toBe(true);
      for (const m of css.matchAll(/font(?:-size)?:\s*(?:\d+\s+)?(\.?\d*\.?\d+)rem/g))
        expect(Number(m[1])).toBeGreaterThanOrEqual(1);
      expect(gzipSync(css).length).toBeLessThanOrEqual(nom === "famille" ? 5 * 1024 : 4 * 1024);
    });
  }
});

/** Jetons de couleur déclarés dans `globals.css` (charte) : une feuille de la famille n'en cite aucun autre. */
const JETONS = new Set(
  [...lire("src/app/globals.css").matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((m) => m[1] ?? ""),
);
