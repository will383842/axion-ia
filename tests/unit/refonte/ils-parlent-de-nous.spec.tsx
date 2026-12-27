/**
 * Famille PR 17 · « Ils parlent de nous » (page nouvelle, v2027).
 * - route FERMÉE : clé « ancienne », zéro passage réel, hors `routing.pathnames` et hors sitemap/llms (D5) ;
 * - schéma des passages ; rendu serveur (un seul h1, aucun JS client sur le hub) ;
 * - JSON-LD : CollectionPage + ItemList + VideoObject sans Clip, jamais Review ni AggregateRating ;
 * - garde des valeurs interdites, liens sortants, feuille sans hex et ≤ 8 Ko gzip.
 * Les passages ci-dessous sont des FIXTURES DE TEST, jamais publiées (`PASSAGES` reste vide).
 */
import { readdirSync, readFileSync } from "node:fs";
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
import { dureeLisible, titreAccentue } from "@/app/[locale]/ils-parlent-de-nous/_v2027/commun";
import {
  jsonLdFiche2027,
  jsonLdHub2027,
  lienHorodate,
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
  `${A}/_v2027/icones.tsx`,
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
  vignette: "/fixture-vignette.webp",
  duree: "PT12M40S",
  slug: "fixture-video",
  transcription: "Texte de test.",
  transcriptionAutorisee: true,
  momentsCles: [
    { titre: "Début", debut: 0, fin: 130 },
    { titre: "Suite", debut: 130, fin: 760 },
  ],
};

const podcast: PassageVideo = {
  ...video,
  id: "fixture-podcast",
  type: "podcasts",
  titre: "Fixture podcast de test",
  media: "Podcast de test",
  resume: "Résumé de test d’un podcast, écrit par nous, de plus de quarante caractères.",
  slug: "fixture-podcast",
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
    const blocsLlms = readdirSync(resolve(RACINE, "src/app/_llms"))
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"))
      .map((f) => `src/app/_llms/${f}`);
    expect(blocsLlms.length).toBeGreaterThan(0);
    for (const f of [
      "src/app/sitemap.ts",
      "src/app/llms.txt/route.ts",
      "src/app/llms-full.txt/route.ts",
      ...blocsLlms,
    ])
      expect(lire(f), f).not.toContain("ils-parlent-de-nous");
  });
});

describe("schéma des passages", () => {
  it("une fixture valide ne produit aucune erreur", () => {
    expect(erreursPassage(article(1))).toEqual([]);
    expect(erreursPassage(video)).toEqual([]);
    expect(erreursPassage(podcast)).toEqual([]);
  });
  it("refuse une vidéo sans vignette (un podcast peut s'en passer)", () => {
    const { vignette: _v, ...sansVignette } = video;
    expect(erreursPassage(sansVignette)).toContain("vidéo sans vignette");
    expect(erreursPassage({ ...sansVignette, type: "podcasts" })).toEqual([]);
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
    expect((html.match(/<article[\s\S]*?<h3/g) ?? []).length).toBe(4);
    // Plus les trois règles de « Comment nous choisissons ».
    expect((html.match(/<h3/g) ?? []).length).toBe(7);
    expect(html).toContain("Une courte citation de test.");
    expect(html).toContain('rel="noopener noreferrer external"');
  });
  it("socle : titres de carte et questions passent par les classes communes", () => {
    expect((html.match(/<h3[^>]*class="p27-h p27-h--3"/g) ?? []).length).toBe(7);
    expect(html).toContain('class="p27-faq ip-faq"');
    expect((html.match(/class="p27-rep"/g) ?? []).length).toBe(3);
    expect(html).not.toContain("<main");
    const fiche = renderToStaticMarkup(<CorpsFiche2027 p={video} />);
    expect(fiche).toContain('<details class="ip-trans">');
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
  it("« Qui parle d'Axion-IA.com ? » ne cite jamais un média payé", () => {
    const reponse = (passages: Passage[]) =>
      renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={passages} />).split("Qui parle")[1];
    const paye = article(2, { sponsorise: true });
    expect(reponse([article(1), paye])).toContain("Média de test 1 (");
    expect(reponse([article(1), paye])).not.toContain("Média de test 2 (");
    expect(reponse([paye])).toContain("Aucun passage à ce jour");
  });
  it("carte de fiche : « Voir la fiche » ; « sans contrepartie » jamais au-dessus d'un sponsorisé", () => {
    const rendu = (p: Passage) =>
      renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={[p]} />);
    expect(rendu(video)).toContain('aria-label="Voir la fiche : Fixture vidéo de test"');
    expect(rendu(video)).not.toContain("moments clés");
    expect(rendu(article(1, { type: "sites" }))).toContain("sans contrepartie");
    expect(rendu(article(1, { type: "sites", sponsorise: true }))).not.toContain(
      "sans contrepartie",
    );
  });
  it("fiche : moments clés vers la plateforme à la bonne seconde, transcription dans le HTML", () => {
    const f = renderToStaticMarkup(<CorpsFiche2027 p={video} />);
    expect(f).toContain('href="https://www.youtube.com/watch?v=TESTTESTTEST&amp;t=130s"');
    expect(f).not.toContain("fixture-video?t=");
    expect(f).toContain("Texte de test.");
    expect((f.match(/<h1/g) ?? []).length).toBe(1);
  });
  it("plateforme sans horodatage connu : moments clés en texte, jamais un lien qui ne mène nulle part", () => {
    const { idYoutube: _, ...sansId } = video;
    const f = renderToStaticMarkup(<CorpsFiche2027 p={sansId} autres={[]} />);
    const liste = /<ol class="ip-moments">[\s\S]*?<\/ol>/.exec(f)?.[0] ?? "";
    expect(liste).toContain("2:10");
    expect(liste).not.toContain("<a ");
  });
  it("fiche : pastille, fil d'Ariane, durée, langue, résumé et prises de parole", () => {
    const f = renderToStaticMarkup(
      <CorpsFiche2027
        p={{ ...video, genre: "entretien", transcription: "[Journaliste] Bonjour.\nSuite." }}
        autres={[]}
      />,
    );
    expect(f).toMatch(/ip-pastille">Vidéo <i>·<\/i> entretien</);
    expect(f).toContain('aria-current="page">Vidéo</li>');
    expect(f).toContain("<dd>12 min 40 s</dd>");
    expect(f).toMatch(/Langue<\/dt><dd[^>]*>Français/);
    expect(f).toContain("<b>Notre résumé</b>");
    expect(f).toContain("<p><b>[Journaliste]</b> Bonjour.</p><p>Suite.</p>");
    // Genre absent : jamais deviné.
    expect(renderToStaticMarkup(<CorpsFiche2027 p={video} />)).toMatch(/ip-pastille">Vidéo<\/p>/);
  });
  it("fiche de podcast : « Écouter », jamais « la vidéo »", () => {
    const f = renderToStaticMarkup(<CorpsFiche2027 p={podcast} autres={[]} />);
    expect(f).toMatch(/ip-pastille">Podcast <i>·<\/i> épisode</);
    expect(f).toContain("Écouter chez Podcast de test, 12 min 40 s (nouvel onglet)");
    expect(f.replace(/<script[\s\S]*?<\/script>/g, "")).not.toMatch(/la vidéo/i);
  });
  it("aucun chargement de tiers avant le clic : une vignette de plateforme n'est jamais affichée", () => {
    const corps = (vignette: string) =>
      [
        <CorpsFiche2027 key="f" p={{ ...video, vignette }} autres={[]} />,
        <CorpsIlsParlentDeNous2027 key="h" passages={[{ ...video, vignette }]} />,
      ].map((e) => renderToStaticMarkup(e).replace(/<script[\s\S]*?<\/script>/g, ""));
    for (const v of ["https://i.ytimg.com/vi/x/hqdefault.jpg", "//i.ytimg.com/x.jpg"])
      for (const h of corps(v)) expect(h).not.toContain("ytimg");
    for (const h of corps("/v.webp")) expect(h).toContain('src="/v.webp"');
  });
  it("appel final : texte unique, marqué pour que le pied ne le répète pas", () => {
    for (const h of [html, renderToStaticMarkup(<CorpsFiche2027 p={video} />)]) {
      expect((h.match(/data-appel-final/g) ?? []).length).toBe(1);
      expect(h.replace(/<[^>]+>/g, "")).toContain(
        "Du temps rendu à vos équipes\u202f? Parlons-en.",
      );
    }
  });
  it("hub : filtre « Tout N », pastille, chapeaux, compteurs et dates des médias", () => {
    expect(html).toMatch(/href="#liste"[\s\S]*?Tout <b>4<\/b>/);
    const texte = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, "");
    expect(texte).toContain("Presse · vidéos · podcasts · sites et blogs");
    expect(texte).toContain("ne recopions jamais un article en entier.");
    expect(texte).toContain("Ce qui se dit d’Axion-IA.com, avec la source.");
    expect(texte).toContain("Articles de journaux et de revues");
    expect(texte).toContain("2 / 3");
    expect(texte).toContain("Chaîne de test (9 mars 2027)");
    expect(texte).not.toContain("—");
  });
  it("vidéo sans fiche : bouton en contour ; site : ligne compacte, pas de carte", () => {
    const { slug: _, ...sansFiche } = video;
    expect(renderToStaticMarkup(<CorpsIlsParlentDeNous2027 passages={[sansFiche]} />)).toMatch(
      /ip-btn--sec"[^>]*>Voir la vidéo/,
    );
    const site = renderToStaticMarkup(
      <CorpsIlsParlentDeNous2027 passages={[article(1, { type: "sites" })]} />,
    );
    expect(site).toContain('<li class="ip-lig"');
    expect(site).not.toContain("<article");
  });
  it("durée et titre accentué", () => {
    expect(["PT2M5S", "PT34M", "PT1H5M", "PT45S", undefined].map(dureeLisible)).toEqual([
      "2 min 05 s",
      "34 min",
      "1 h 05 min",
      "45 s",
      null,
    ]);
    expect(titreAccentue("L’IA, pour qui ?")).toEqual({
      avant: "L’IA, pour ",
      accent: "qui\u202f?",
    });
    expect(titreAccentue("Entretien")).toBe("Entretien");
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
  it("CollectionPage + ItemList ; VideoObject sans Clip (aucun lecteur sur notre page)", () => {
    expect(texteLd).toContain("CollectionPage");
    expect(texteLd).toContain("ItemList");
    expect(texteLd).toContain("VideoObject");
    expect(texteLd).not.toMatch(/"Clip"|hasPart/);
    expect(texteLd).toContain("youtube-nocookie.com/embed/TESTTESTTEST");
  });
  it("les moments clés ouvrent la source à la bonne seconde, sinon aucun lien", () => {
    expect(lienHorodate(video, 130)).toBe("https://www.youtube.com/watch?v=TESTTESTTEST&t=130s");
    const { idYoutube: _, ...sansId } = video;
    expect(lienHorodate(sansId, 5)).toBeNull();
    const vers = (url: string) => lienHorodate({ ...sansId, url }, 5);
    expect(vers("https://youtu.be/x")).toBe("https://youtu.be/x?t=5s");
    expect(vers("https://vimeo.com/1")).toBe("https://vimeo.com/1#t=5s");
    expect(vers("https://www.dailymotion.com/video/x")).toContain("?start=5");
    expect(vers("https://youtube.com.exemple.invalid/x")).toBeNull();
  });
  it("podcast : PodcastEpisode, jamais VideoObject, sur la fiche comme dans la liste", () => {
    const [episode, page] = jsonLdFiche2027(podcast) as Record<string, unknown>[];
    expect(episode).toMatchObject({
      "@type": "PodcastEpisode",
      datePublished: "2027-03-09",
      partOfSeries: { "@type": "PodcastSeries", name: "Podcast de test" },
      associatedMedia: { "@type": "AudioObject", transcript: "Texte de test." },
    });
    expect(page).toMatchObject({ mainEntity: { "@id": episode?.["@id"] } });
    expect(String(episode?.["@id"])).toMatch(/#episode$/);
    expect(JSON.stringify(jsonLdFiche2027(podcast))).not.toContain("VideoObject");
    expect(JSON.stringify(jsonLdHub2027([podcast]))).toContain(String(episode?.["@id"]));
  });
  it("pages reliées : mainEntity et about, sur la fiche et sur le hub", () => {
    const [media, page] = jsonLdFiche2027(video) as Record<string, unknown>[];
    const org = { "@id": expect.stringMatching(/#organization$/) };
    expect(page).toMatchObject({ mainEntity: { "@id": media?.["@id"] }, about: org });
    const [collection, liste] = jsonLdHub2027([video]) as Record<string, unknown>[];
    expect(collection).toMatchObject({ mainEntity: { "@id": liste?.["@id"] }, about: org });
    expect(page).toMatchObject({ isPartOf: { "@id": collection?.["@id"] } });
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
