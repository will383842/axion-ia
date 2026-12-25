/**
 * Famille PR 17 · « Ils parlent de nous » (page nouvelle, v2027).
 * - route FERMÉE : clé « ancienne », zéro passage réel, hors `routing.pathnames` et hors sitemap/llms (D5) ;
 * - schéma des passages ; rendu serveur (un seul h1, aucun JS client sur le hub) ;
 * - JSON-LD : CollectionPage + ItemList + VideoObject/Clip, jamais Review ni AggregateRating ;
 * - garde des valeurs interdites, liens sortants, feuille sans hex et ≤ 8 Ko gzip.
 * Les passages ci-dessous sont des FIXTURES DE TEST, jamais publiées (`PASSAGES` reste vide).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { REFONTE } from "@/lib/refonte/pages";
import {
  PASSAGES,
  erreursPassage,
  passageParSlug,
  passagesVisibles,
  slugsFiches,
  type Passage,
  type PassageVideo,
} from "@/content/ils-parlent-de-nous";
import { CorpsIlsParlentDeNous2027 } from "@/app/[locale]/ils-parlent-de-nous/_v2027/Corps";
import { CorpsFiche2027 } from "@/app/[locale]/ils-parlent-de-nous/_v2027/CorpsFiche";
import {
  jsonLdFiche2027,
  jsonLdHub2027,
  secondesDe,
} from "@/app/[locale]/ils-parlent-de-nous/_v2027/jsonld-2027";
import { sansCommentaires, trouverInterdits } from "./outils/garde-valeurs";
import { lienResolu } from "./outils/liens";

const RACINE = resolve(__dirname, "../../..");
const lire = (rel: string) => readFileSync(resolve(RACINE, rel), "utf8");
const A = "src/app/[locale]/ils-parlent-de-nous";
const SOURCES = [
  `${A}/_v2027/Corps.tsx`,
  `${A}/_v2027/CorpsFiche.tsx`,
  `${A}/_v2027/commun.tsx`,
  `${A}/_v2027/jsonld-2027.ts`,
  `${A}/_v2027/meta-2027.ts`,
  "src/content/ils-parlent-de-nous.ts",
];

const article = (n: number, extra: Partial<Passage> = {}): Passage =>
  ({
    id: `fixture-article-${n}`,
    type: "presse",
    titre: `Fixture de test ${n}`,
    media: `Média de test ${n}`,
    url: `https://media-test-${n}.invalid/article`,
    date: `2027-01-0${n}`,
    verifieLe: "2027-01-10",
    resume: "Résumé de test écrit avec nos mots, suffisamment long pour passer le schéma.",
    citation: "Une courte citation de test.",
    capture: { src: "/x.webp", largeur: 1400, hauteur: 300, alt: "Capture du titre, test" },
    ...extra,
  }) as Passage;

const video: PassageVideo = {
  id: "fixture-video",
  type: "videos",
  titre: "Fixture vidéo de test",
  media: "Chaîne de test",
  url: "https://chaine-test.invalid/v",
  date: "2027-03-09",
  verifieLe: "2027-03-10",
  resume: "Résumé de test d’une vidéo, écrit par nous, de plus de quarante caractères.",
  idYoutube: "TESTTESTTEST",
  duree: "PT12M40S",
  slug: "fixture-video",
  transcription: "Texte de test.",
  transcriptionAutorisee: true,
  momentsCles: [
    { titre: "Début", debut: 0, fin: 130 },
    { titre: "Suite", debut: 130, fin: 760 },
  ],
};

describe("route fermée", () => {
  it("clé « ancienne », aucun passage réel, aucune fiche", () => {
    expect(REFONTE.pages["ils-parlent-de-nous"]).toBe("ancienne");
    expect(PASSAGES).toHaveLength(0);
    expect(slugsFiches()).toEqual([]);
  });
  it("les deux pages passent par l'interrupteur et répondent notFound()", () => {
    for (const f of [`${A}/page.tsx`, `${A}/[slug]/page.tsx`]) {
      const s = lire(f);
      expect(s).toContain('pageNouvelle("ils-parlent-de-nous"');
      expect(s).toContain("notFound()");
    }
  });
  it("hors routing.pathnames, hors sitemap et hors llms", () => {
    expect(lire("src/i18n/routing.ts")).not.toContain("ils-parlent-de-nous");
    for (const f of ["src/app/sitemap.ts", "src/app/_llms"]) {
      try {
        expect(lire(f)).not.toContain("ils-parlent-de-nous");
      } catch (e) {
        if (
          (e as NodeJS.ErrnoException).code !== "ENOENT" &&
          (e as NodeJS.ErrnoException).code !== "EISDIR"
        )
          throw e;
      }
    }
  });
});

describe("schéma des passages", () => {
  it("une fixture valide ne produit aucune erreur", () => {
    expect(erreursPassage(article(1))).toEqual([]);
    expect(erreursPassage(video)).toEqual([]);
  });
  it("refuse une transcription sans autorisation, un lien non https, un premier moment ≠ 0", () => {
    expect(erreursPassage({ ...video, transcriptionAutorisee: false })).toContain(
      "transcription sans autorisation",
    );
    expect(erreursPassage(article(1, { url: "http://x.invalid" }))).toContain("url non https");
    expect(erreursPassage({ ...video, momentsCles: [{ titre: "a", debut: 5, fin: 9 }] })).toContain(
      "le premier moment clé doit débuter à 0",
    );
  });
  it("une carte « à vérifier » est invisible, le plus récent d'abord", () => {
    const l = passagesVisibles([article(1), article(2), article(3, { aVerifier: true })]);
    expect(l.map((p) => p.id)).toEqual(["fixture-article-2", "fixture-article-1"]);
    expect(passageParSlug("fixture-video", [video])?.id).toBe("fixture-video");
  });
});

describe("rendu serveur", () => {
  const html = renderToStaticMarkup(
    <CorpsIlsParlentDeNous2027
      passages={passagesVisibles([article(1), article(2), article(3), video])}
    />,
  );
  it("un seul h1, un h3 par carte, citation et résumé dans le HTML", () => {
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
    expect((html.match(/<h3/g) ?? []).length).toBe(4);
    expect(html).toContain("Une courte citation de test.");
    expect(html).toContain('rel="noopener noreferrer external"');
  });
  it("socle : titres de carte et questions passent par les classes communes", () => {
    expect((html.match(/<h3[^>]*class="p27-h p27-h--3"/g) ?? []).length).toBe(4);
    expect(html).toContain('class="p27-faq ip-faq"');
    expect((html.match(/class="p27-rep"/g) ?? []).length).toBe(3);
    expect(html).not.toContain("<main");
    const fiche = renderToStaticMarkup(<CorpsFiche2027 p={video} />);
    expect(fiche).toContain('class="p27-faq ip-faq"');
    expect(fiche).not.toContain("<main");
  });
  it("capture : dimensions réelles et alt ; état vide sans passage", () => {
    expect(html).toContain('width="1400"');
    expect(html).toContain('height="300"');
    expect(renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={[]} />)).toContain(
      "Aucun passage pour le moment",
    );
  });
  it("un contenu sponsorisé sort en rel=sponsored et n'entre pas dans subjectOf", () => {
    const s = article(1, { sponsorise: true });
    expect(renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={[s]} />)).toContain(
      "sponsored",
    );
    const org = jsonLdHub2027([s]).find(
      (n) => (n as { "@type"?: string })["@type"] === "Organization",
    ) as {
      subjectOf: unknown[];
    };
    expect(org.subjectOf).toHaveLength(0);
  });
  it("carte : « moments clés » seulement s'il y en a ; « sans contrepartie » jamais au-dessus d'un sponsorisé", () => {
    const rendu = (p: Passage) =>
      renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={[p]} />);
    expect(rendu(video)).toContain("Voir la fiche : moments clés");
    const sans = rendu({ ...video, momentsCles: [] });
    expect(sans).toContain(">Voir la fiche</a>");
    expect(sans).not.toContain("moments clés");
    expect(rendu(article(1, { type: "sites" }))).toContain("sans contrepartie");
    expect(rendu(article(1, { type: "sites", sponsorise: true }))).not.toContain(
      "sans contrepartie",
    );
  });
  it("fiche : moments clés liés par ?t=, transcription dans le HTML", () => {
    const f = renderToStaticMarkup(<CorpsFiche2027 p={video} />);
    expect(f).toContain("?t=130");
    expect(f).toContain("Texte de test.");
    expect((f.match(/<h1/g) ?? []).length).toBe(1);
  });
  it("fiche de podcast : « Le podcast » et « Écouter », jamais « La vidéo » ; façade sans vignette", () => {
    const podcast: PassageVideo = {
      ...video,
      id: "fixture-podcast",
      type: "podcasts",
      titre: "Fixture podcast de test",
      media: "Podcast de test",
      resume: "Résumé de test d’un podcast, écrit par nous, de plus de quarante caractères.",
      slug: "fixture-podcast",
    };
    const facade = (h: string) => /<a class="ip-facade"[\s\S]*?<\/a>/.exec(h)?.[0] ?? "";
    const f = renderToStaticMarkup(<CorpsFiche2027 p={podcast} autres={[]} />);
    expect(f).toMatch(/<h2[^>]*>(?:<[^>]+>)*Le podcast</);
    expect(f).toContain("Écouter chez Podcast de test (nouvel onglet)");
    expect(f.replace(/<script[\s\S]*?<\/script>/g, "")).not.toMatch(/la vidéo/i);
    // Sans vignette : la façade reste un lien lisible, sans image de fond vide.
    expect(facade(f)).toContain(">Écouter</span>");
    expect(facade(f)).toContain(`href="${podcast.url}"`);
    expect(facade(f)).not.toMatch(/style=|background-image|undefined/);
    // Témoins : la vidéo garde ses libellés, et une vignette fournie est bien posée.
    const v = renderToStaticMarkup(<CorpsFiche2027 p={video} autres={[]} />);
    expect(v).toMatch(/<h2[^>]*>(?:<[^>]+>)*La vidéo</);
    expect(facade(v)).toContain(">Voir la vidéo</span>");
    const avec = renderToStaticMarkup(
      <CorpsFiche2027 p={{ ...podcast, vignette: "/v.webp" }} autres={[]} />,
    );
    expect(facade(avec)).toContain("background-image:url(/v.webp)");
  });
});

describe("JSON-LD", () => {
  const texteLd = JSON.stringify([
    ...jsonLdHub2027(passagesVisibles([article(1), video])),
    ...jsonLdFiche2027(video),
  ]);
  it("jamais Review ni AggregateRating", () => {
    expect(texteLd).not.toMatch(/"Review"|AggregateRating|"Article"/);
  });
  it("CollectionPage + ItemList ; VideoObject avec un Clip par moment clé", () => {
    expect(texteLd).toContain("CollectionPage");
    expect(texteLd).toContain("ItemList");
    expect(texteLd).toContain("VideoObject");
    expect((texteLd.match(/"Clip"/g) ?? []).length).toBe(2);
    expect(texteLd).toContain("youtube-nocookie.com/embed/TESTTESTTEST");
  });
  it("durée ISO lue en secondes", () => {
    expect(secondesDe("PT12M40S")).toBe(760);
    expect(secondesDe(undefined)).toBe(0);
  });
});

describe("garde des sources et de la feuille", () => {
  it("aucune valeur interdite dans les sources de la famille", () => {
    for (const f of SOURCES) expect(trouverInterdits(sansCommentaires(lire(f))), f).toEqual([]);
  });
  it("liens sortants internes = pages sur disque", () => {
    for (const f of SOURCES) {
      for (const m of sansCommentaires(lire(f)).matchAll(/href=\{?[`"]\/fr(\/[a-z0-9/-]*)/g)) {
        const h = m[1] as string;
        expect(lienResolu(h), `${f} → ${h}`).toBe(true);
      }
    }
  });
  it("feuille : sans hex, sous .p27, ≤ 8 Ko gzip", () => {
    const css = lire("public/refonte/pages/ils-parlent-de-nous.css");
    expect(sansCommentaires(css)).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    const regles = sansCommentaires(css)
      .split("}")
      .map((r) => r.split("{")[0]?.trim() ?? "")
      .filter((s) => s && !s.startsWith("@") && !/^\d/.test(s));
    for (const sel of regles) expect(sel.startsWith(".p27"), sel).toBe(true);
    expect(gzipSync(css).length).toBeLessThan(8 * 1024);
  });
  it("aucun lecteur ni iframe dans le HTML serveur de la fiche (aucun JavaScript client)", () => {
    expect(renderToStaticMarkup(<CorpsFiche2027 p={video} />)).not.toContain("<iframe");
  });
});
