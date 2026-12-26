/**
 * Interventions v2027 (découverte, individuel, dirigeants, vision stratégique, demande) :
 * corps serveur, interdits, liens, canonique des doublons, interrupteur éteint.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import {
  sansCommentaires,
  trouverInterdits,
} from "../../../../../../../tests/unit/refonte/outils/garde-valeurs";
import {
  lienResolu,
  sourcesDeRedirection,
} from "../../../../../../../tests/unit/refonte/outils/liens";
import { CorpsDirigeants2027 } from "../../../dirigeants/_v2027/Corps";
import { CONFIG_DIRIGEANTS } from "../../../dirigeants/_v2027/contenu-2027";
import { CorpsVision2027 } from "../../../dirigeant-vision-strategique/_v2027/Corps";
import { CONFIG_VISION } from "../../../dirigeant-vision-strategique/_v2027/contenu-2027";
import { CorpsIndividuel2027 } from "../../../individuel/_v2027/Corps";
import { CONFIG_INDIVIDUEL } from "../../../individuel/_v2027/contenu-2027";
import { CorpsDecouverte2027 } from "../Corps";
import { CONFIG_DECOUVERTE } from "../contenu-2027";
import { metaIntervention2027 } from "../meta-intervention";

const RACINE = resolve(__dirname, "../../../../../../..");
const texte = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<\/(?:li|p|h\d|dt|dd|summary|div)>/g, ".")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&");
const hrefs = (html: string) => [...html.matchAll(/href="(\/fr[^"#?]*)/g)].map((m) => m[1] ?? "");
const titreDe = (m: { title?: unknown }) =>
  String(
    m.title && typeof m.title === "object" && "absolute" in m.title ? m.title.absolute : m.title,
  );

const COACHINGS = [
  { config: CONFIG_DECOUVERTE, html: renderToStaticMarkup(<CorpsDecouverte2027 />) },
  { config: CONFIG_INDIVIDUEL, html: renderToStaticMarkup(<CorpsIndividuel2027 />) },
  { config: CONFIG_DIRIGEANTS, html: renderToStaticMarkup(<CorpsDirigeants2027 />) },
  { config: CONFIG_VISION, html: renderToStaticMarkup(<CorpsVision2027 />) },
];
const TOUTES = COACHINGS.map((c) => ({ nom: c.config.slug, html: c.html }));

describe("interrupteur : pages allumées, page.tsx importe _v2027 à la demande", () => {
  it("clés « interventions » (lot 6) et « interventions-demande » (lot 2) à « nouvelle »", () => {
    expect(REFONTE.pages.interventions).toBe("nouvelle");
    expect(REFONTE.pages["interventions-demande"]).toBe("nouvelle");
  });
  it.each([
    "coaching-decouverte",
    "individuel",
    "dirigeants",
    "dirigeant-vision-strategique",
    "demande",
  ])("%s/page.tsx", (d) => {
    const src = readFileSync(
      resolve(RACINE, "src/app/[locale]/interventions", d, "page.tsx"),
      "utf8",
    );
    expect(src).not.toMatch(/from\s+["'][^"']*_v2027/);
    expect(src).toMatch(/await import\(["'][^"']*_v2027/);
    expect(src).toMatch(/pageNouvelle\("interventions(?:-demande)?"/);
  });
});

describe.each(TOUTES)("page $nom", ({ html }) => {
  it("un seul H1, marqueur de bascule, feuille statique, En bref", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain("/refonte/pages/interventions.css");
    expect(html).toContain("data-en-bref");
  });
  it("aucun interdit, aucun prix de coaching, aucun délai de rapport", () => {
    const t = texte(html);
    expect(
      trouverInterdits(t.replace(/1[\s\u00a0\u202f]490[\s\u00a0\u202f]€[\s\u00a0\u202f]HT/g, "")),
    ).toEqual([]);
    expect(t).not.toMatch(
      /Qualiopi|\bAxion-IA\b(?!\.com)|certifi|sous\s+\d+\s*(?:jours|h)\b|\bdélai/i,
    );
    expect(t.replace(/1[\s\u00a0\u202f]490[\s\u00a0\u202f]€/g, "")).not.toMatch(/€/);
  });
  it("JSON-LD sans Offer ni AggregateRating ; HowTo seulement si le déroulé est visible (V3b) ; fil d'Ariane et FAQ", () => {
    expect(html).toContain('"@type":"BreadcrumbList"');
    expect(html).toContain('"@type":"FAQPage"');
    expect(html).not.toMatch(/"@type":"(?:Offer|AggregateRating)"/);
    if (/"@type":"HowTo"/.test(html)) expect(html).toContain('class="iv-tl"');
  });
  it("aucun ImageObject : la page n'affiche pas ces photos", () => {
    expect(html).not.toContain('"@type":"ImageObject"');
  });
  it("tous les liens du corps existent", () => {
    for (const h of new Set(hrefs(html))) {
      expect(lienResolu(h.replace(/^\/fr/, "") || "/"), h).toBe(true);
    }
  });
});

describe("retouches d'écran du lot 6", () => {
  it.each(COACHINGS)(
    "$config.slug : « Une personne, ou toute l'équipe ? » sans point médian en fin de ligne",
    ({ html }) => {
      const bloc = html.match(/<section[^>]*id="comparer"[\s\S]*?<\/section>/)?.[0] ?? "";
      expect(bloc).toContain('href="/fr/journee-ia"');
      expect(bloc).toContain('href="/fr/formations"');
      // Le lien occupe sa propre ligne : un « · » juste avant lui resterait seul en fin de ligne.
      expect(bloc).not.toMatch(/·\s*(?:<|$)/);
    },
  );

  it("pastille des dirigeants : au moins 12 px avant le bord de l'écran au téléphone", () => {
    const css = readFileSync(
      resolve(RACINE, "public/refonte/pages/interventions-dirigeants.css"),
      "utf8",
    );
    const socle = readFileSync(resolve(RACINE, "public/refonte/socle-2027.css"), "utf8");
    // Première règle = téléphone ; la règle de l'ordinateur vient après, dans la media query.
    const regle = css.match(/\.p27 \.di-pastille \{([^}]*)\}/)?.[1] ?? "";
    const px = (nom: string) =>
      Number(regle.match(new RegExp(`(?:^|\\s)${nom}:\\s*(-?\\d+)px`))?.[1]);
    const angle = (Number(regle.match(/rotate\((\d+)deg\)/)?.[1]) * Math.PI) / 180;
    const gouttiere = Number(socle.match(/--gutter:\s*(\d+)px/)?.[1]);
    const debord = (px("width") * (Math.cos(angle) + Math.sin(angle) - 1)) / 2;
    expect(gouttiere + px("right") - debord).toBeGreaterThanOrEqual(12);
  });
});

describe("pages de coaching", () => {
  it.each(COACHINGS)("$config.slug : WebPage sans Service (V2-08), boutons", ({ config, html }) => {
    expect(html).not.toContain('"@type":"Service"');
    expect(html).toContain('"@type":"WebPage"');
    expect(html).toContain(config.appui);
    expect(html).toContain('href="/fr/appel"');
    expect(html).not.toMatch(/\/appel\?depuis=/);
    expect(html).toContain("plausible-event-depuis=" + config.depuis + '"');
    expect(html).toContain(`href="/fr/interventions/demande?objet=${config.objet}"`);
    expect(html).toContain("Demander cette journée");
    expect(html).toContain("/refonte/pages/");
    for (const x of config.faq) expect(html).toContain(`"name":"${x.q}"`);
  });

  it("le prix de la Journée IA vient de pricing.ts, jamais écrit dans les textes", () => {
    const html = COACHINGS[1]?.html ?? "";
    expect(texte(html)).toMatch(/1[\s\u00a0\u202f]490[\s\u00a0\u202f]€[\s\u00a0\u202f]HT/);
    for (const f of ["contenu-2027.ts", "comparer.ts"]) {
      const src = sansCommentaires(readFileSync(resolve(__dirname, "..", f), "utf8"));
      expect(src).not.toMatch(/1[\s ]?490/);
    }
  });

  it("les trois doublons déclarent /fr/un-a-un comme canonique ; la découverte, elle-même", async () => {
    for (const c of [CONFIG_INDIVIDUEL, CONFIG_DIRIGEANTS, CONFIG_VISION]) {
      expect(c.doublonDeUnAUn).toBe(true);
      const m = await metaIntervention2027(c);
      expect(String(m.alternates?.canonical)).toContain("/fr/un-a-un");
      expect(titreDe(m).length).toBeLessThanOrEqual(60);
      expect(String(m.description).length).toBeLessThanOrEqual(155);
    }
    const d = await metaIntervention2027(CONFIG_DECOUVERTE);
    expect(String(d.alternates?.canonical)).toContain("/fr/interventions/coaching-decouverte");
    expect(titreDe(d)).toMatch(/· Axion-IA\.com$/);
    expect(titreDe(d).length).toBeLessThanOrEqual(60);
  });

  it("la redirection des trois doublons est PROPOSÉE, jamais activée dans les redirections", () => {
    const sources = sourcesDeRedirection();
    for (const d of ["individuel", "dirigeants", "dirigeant-vision-strategique"]) {
      const motif = new RegExp(`^(?:/fr|/:locale(?:\\(fr\\|en\\))?)?/interventions/${d}$`);
      expect(sources.filter((s) => motif.test(s))).toEqual([]);
    }
    const doc = readFileSync(resolve(RACINE, "docs/refonte/PROPOSITION-REDIRECTION.md"), "utf8");
    expect(doc).toContain("/fr/un-a-un");
  });
});
