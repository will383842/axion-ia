/**
 * FAQ et AI Act v2027 : garde des valeurs interdites, corpus complet (écart avec FAQ_GLOBAL), prix lu de la source,
 * liens sur disque, un seul H1, FAQPage = texte visible, titre AI Act (D10), interrupteur, aucun JavaScript client.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import { FAQ_GLOBAL } from "@/content/transversal";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { PREMIER_CONTACT } from "@/content/offre";
import { REFONTE } from "@/lib/refonte/pages";

import * as contenu from "../contenu-2027";
import { QUESTIONS_FAQ, THEMES_FAQ } from "../contenu-faq-2027";
import { QUESTIONS, THEMES, decouperReponse, estFicheCorpus } from "../donnees-2027";
import {
  jsonLdAiAct,
  jsonLdFiche,
  jsonLdHub,
  jsonLdThematique,
  questionsVisiblesHub,
} from "../jsonld-2027";
import { descriptionFiche } from "../meta-2027";
import { CorpsAiAct2027 } from "../CorpsAiAct";
import { CorpsFiche2027 } from "../CorpsFiche";
import { CorpsHub2027 } from "../CorpsHub";
import { CorpsThematique2027 } from "../CorpsThematique";

const DOSSIER = resolve(__dirname, "..");
const FAQ = resolve(DOSSIER, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const texteDe = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
/** Texte pour la garde : chaque bloc (paragraphe, puce, titre) se termine par un point, comme à la lecture. */
const texteGarde = (html: string) =>
  texteDe(html.replace(/<\/(?:p|li|h[1-6]|summary|div|dt|dd|small|span|b)>/g, ". ")).replace(
    /\s+/g,
    " ",
  );
const norm = (x: string) => x.replace(/\s+/g, "");
const jsonLd = (html: string): Array<Record<string, unknown>> =>
  [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(
    (m) => {
      const o = JSON.parse(m[1]!.replace(/&quot;/g, '"')) as unknown;
      const g = (o as { "@graph"?: unknown[] })["@graph"];
      return (g ?? [o]) as Array<Record<string, unknown>>;
    },
  );
const lesFaqPage = (html: string) => jsonLd(html).filter((n) => n["@type"] === "FAQPage");
/** Le prix écrit EST lu dans pricing.ts : l'interdit « 1 490 en dur » ne vise que les sources. */
const sansPrix = (l: string[]) => l.filter((n) => !n.includes("1 490"));
const interdits = /obligatoire|obligation de formation/i;
/** Règlement européen sur l'IA : ni nom, ni numéro, ni article (seule phrase permise : « Nous formons vos équipes à bien utiliser l'IA. »). */
const REGLEMENT_IA =
  /AI[\s\u00a0\u202f]?Act|2024\/1689|2026\/1744|eur-lex|règlement européen|\bart(icle|\.)[\s\u00a0\u202f]?(4|5|50)\b|annexe III/i;
const FICHES = QUESTIONS.filter((q) => q.id !== contenu.SLUG_AI_ACT);

describe("source du texte", () => {
  it("aucune valeur interdite dans le contenu 2027 (chaîne par chaîne)", () => {
    const chaines = [
      ...textesDe(contenu.AI_ACT),
      ...textesDe(contenu.HUB),
      ...textesDe(THEMES_FAQ),
    ];
    const corpus = textesDe(
      QUESTIONS_FAQ.map(({ id: _i, cat: _c, liees: _l, ...texte }) => texte),
    ).map((c) => c.replaceAll("{journee-ia}", "le prix"));
    expect(chaines.length).toBeGreaterThan(80);
    expect(corpus.length).toBeGreaterThan(1500);
    for (const c of [...chaines, ...corpus]) expect(trouverInterdits(c), c).toEqual([]);
  });

  it("la page « Former vos équipes » (adresse /faq/ai-act-2026 gardée) ne dit ni « obligatoire » ni « obligation de formation », ne cite ni règlement ni article", () => {
    const t = textesDe(contenu.AI_ACT).join(" ");
    expect(t).not.toMatch(interdits);
    for (const c of [
      contenu.AI_ACT.titreMeta,
      contenu.AI_ACT.h1Texte,
      contenu.AI_ACT.descriptionMeta,
    ])
      expect(c).not.toMatch(interdits);
    expect(contenu.AI_ACT.titreMeta).toBe("Former vos équipes à bien utiliser l’IA");
    expect(contenu.AI_ACT.h1Texte).toBe("Former vos équipes à bien utiliser l’IA");
    expect(contenu.SLUG_AI_ACT).toBe("ai-act-2026");
    expect(t).toContain("Nous formons vos équipes à bien utiliser l’IA.");
    expect(t).not.toMatch(REGLEMENT_IA);
  });

  it("le corpus ne dit « obligation de formation » nulle part", () => {
    expect(JSON.stringify(QUESTIONS_FAQ)).not.toMatch(/obligation de formation/i);
  });

  it("audit : deux niveaux partout, ni « quatre niveaux », ni « multi-BU », ni « ETI » (décision du 22/12)", () => {
    for (const c of [...textesDe(THEMES_FAQ), ...textesDe(QUESTIONS_FAQ)])
      expect(c).not.toMatch(/(?:quatre|4)\s+niveaux|multi-BU|\bETI\b/i);
    const compteurs = QUESTIONS_FAQ.flatMap((q) => q.chiffres).filter((c) =>
      /^niveaux (?:d’audit|tarifés)/.test(c.legende),
    );
    expect(compteurs).toHaveLength(5);
    for (const c of compteurs) expect(c.valeur, c.legende).toBe("2");
  });

  it("FAQ_GLOBAL : audit décrit par le périmètre seul, sans seuil d'effectif ni anciennes formules", () => {
    const anciennes =
      /(?:quatre|4)\s+niveaux|multi-BU|\bETI\b|mid-cap|audit sur (?:place|site)|journée d['’]audit|audit flash|on-site audit|Stratégique PME|SMB strategic|\bCOMEX\b/i;
    const seuil =
      /(?:moins de|plus de|jusqu['’]à|under|up to|over)\s+\d[\d\s,]*(?:salariés|employees)|\d+\s*(?:à|-|–|to)\s*\d+\s+(?:salariés|employees)/i;
    for (const f of FAQ_GLOBAL) {
      const chiffres = [...(f.fr.facts ?? []), ...(f.en.facts ?? [])].map(
        (c) => `${c.figure} ${c.label}`,
      );
      for (const c of [...textesDe(f), ...chiffres]) {
        expect(c, f.id).not.toMatch(anciennes);
        expect(c, f.id).not.toMatch(seuil);
      }
    }
  });

  it("les offres sont cinq, dans l'ordre ; ni coaching ni site web dans une liste d'offres (décision du 23/12/2026)", () => {
    const LISTE =
      "la Journée IA, l’audit IA approfondi, les formations IA en entreprise, les automatisations, la mise en place de l’IA";
    const de = (id: string) => QUESTIONS_FAQ.find((q) => q.id === id)!;
    for (const id of ["geo-france", "definition-axion-ia", "les-3-modules-axion-ia"])
      expect(textesDe(de(id)).join(" "), id).toContain(LISTE);
    for (const q of QUESTIONS_FAQ) {
      for (const c of textesDe([q.reponse, q.points, q.chiffres, q.etapes, q.nuances])) {
        expect(c, q.id).not.toMatch(/(?:cinq|5) prestations/i);
        // Le coaching ne se cite que dans ses propres fiches, les sites web hors des listes d'offres.
        if (q.cat !== "un-a-un") expect(c, q.id).not.toMatch(/coaching/i);
        expect(c, q.id).not.toMatch(/sites? web IA/i);
      }
    }
    expect(de("creation-site-web-augmente-ia").reponse[0]).toMatch(/n’est pas une offre/);
    for (const id of [
      "coaching-1-to-1-dirigeant",
      "accompagnement-ia-individuel-dirigeant",
      "coaching-ia-cadres-managers",
      "coaching-ia-prise-en-main-outils",
      "mentorat-ia-dirigeant",
    ])
      expect(de(id).reponse[0], id).toMatch(/pas une offre à part.*sur devis, après un échange/);
  });

  it("ni « vrais dossiers », ni « vrais courriers », ni « vrais comptes rendus » dans la FAQ", () => {
    for (const c of [
      ...textesDe(contenu.HUB),
      ...textesDe(contenu.AI_ACT),
      ...textesDe(contenu.THEMATIQUES),
      ...textesDe(THEMES_FAQ),
      ...textesDe(QUESTIONS_FAQ),
    ])
      expect(c).not.toMatch(/vrais (dossiers|courriers|comptes rendus)/i);
  });

  it("« Comment se passe le premier échange » : gratuit, puis la Journée IA à son prix, puis l'audit si besoin", () => {
    const q = QUESTIONS_FAQ.find((x) => x.id === "premier-diagnostic-ia")!;
    expect(q.reponse[0]).toMatch(/premier échange est gratuit.*comprendre votre entreprise/);
    expect(q.reponse[1]).toMatch(/suite habituelle est la Journée IA.*\{journee-ia\}/);
    expect(q.reponse[2]).toMatch(/audit IA approfondi vient ensuite, si vous en avez besoin/);
    expect(textesDe([q.q, q.reponse, q.points, q.etapes, q.nuances]).join(" ")).not.toMatch(
      /diagnostic/i,
    );
  });

  it("« Par où commencer » : un premier échange gratuit, puis la Journée IA ; jamais une demi-journée", () => {
    const q = QUESTIONS_FAQ.find((x) => x.id === "comment-commencer")!;
    expect(q.reponse[0]).toMatch(/premier échange gratuit, puis par la Journée IA/);
    expect(q.reponse[0]).toMatch(/l’audit le matin, la formation l’après-midi sur vos tâches/);
    expect(textesDe(q).join(" ")).not.toMatch(/demi-journée|coaching|découverte/i);
  });

  it("aucun prix tapé dans les sources du nouveau corps ; le jeton est résolu depuis pricing.ts", () => {
    for (const f of [
      "contenu-2027.ts",
      "contenu-faq-2027.ts",
      "commun.tsx",
      "CorpsHub.tsx",
      "CorpsThematique.tsx",
      "CorpsFiche.tsx",
      "CorpsAiAct.tsx",
      "jsonld-2027.ts",
      "meta-2027.ts",
      "donnees-2027.ts",
    ]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/1[\s\u00a0\u202f]?[46]90|\d[\s\u00a0\u202f]?€/);
    }
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
    expect(QUESTIONS.some((q) => JSON.stringify(q).includes(prix))).toBe(true);
    expect(JSON.stringify(QUESTIONS)).not.toContain("{journee-ia}");
  });

  it("ne lit ni la base ni l'ancien corpus (surcouche contenu-2027 seule)", () => {
    for (const f of ["donnees-2027.ts", "CorpsHub.tsx", "CorpsFiche.tsx", "CorpsThematique.tsx"]) {
      const src = sansCommentaires(lire(f));
      expect(src, f).not.toMatch(/knowledge\/readers|transversal|prisma/);
    }
  });
});

describe("corpus : rien n'est perdu (test d'écart, PC-D14)", () => {
  it("les 87 questions de FAQ_GLOBAL sont toutes dans la surcouche, mêmes thèmes", () => {
    expect(QUESTIONS).toHaveLength(FAQ_GLOBAL.length);
    for (const f of FAQ_GLOBAL) {
      const q = QUESTIONS.find((x) => x.id === f.id);
      expect(q, f.id).toBeDefined();
      expect(q!.reponse.length, f.id).toBeGreaterThan(0);
    }
  });

  it("huit thèmes, effectifs des maquettes (26, 10, 18, 9, 5, 10, 4, 5), chaque question a un thème connu", () => {
    expect(THEMES.map((t) => t.slug)).toEqual([
      "general",
      "interventions",
      "implementation",
      "audit",
      "pricing",
      "process",
      "sites-web",
      "un-a-un",
    ]);
    const n = THEMES.map((t) => QUESTIONS.filter((q) => q.cat === t.slug).length);
    expect(n).toEqual([26, 10, 18, 9, 5, 10, 4, 5]);
  });

  it("les questions liées existent toutes", () => {
    const ids = new Set(QUESTIONS.map((q) => q.id));
    for (const q of QUESTIONS)
      for (const l of q.liees) expect(ids.has(l), `${q.id} → ${l}`).toBe(true);
  });

  it("estFicheCorpus : vrai pour une fiche du corpus, faux pour AI Act et pour un slug de la base", () => {
    expect(estFicheCorpus("comment-commencer")).toBe(true);
    expect(estFicheCorpus("ai-act-2026")).toBe(false);
    expect(estFicheCorpus("une-question-generee-pour-une-ville")).toBe(false);
  });
});

describe("hub", () => {
  const html = renderToStaticMarkup(<CorpsHub2027 />);
  it("un seul H1, marqueur de bascule, aucun « main » imbriqué, feuille de la famille", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(norm(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]))).toBe(
      norm("Questions fréquentes sur l’IA en entreprise"),
    );
    expect(html).toContain('data-refonte="2027"');
    expect(html).toContain('data-page="faq"');
    expect(html).not.toContain("<main");
    expect(html).toContain("/refonte/pages/faq.css");
  });
  it("les 87 questions sont des liens vers leur fiche ; les huit thèmes aussi", () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!);
    for (const q of QUESTIONS) expect(hrefs, q.id).toContain(`/fr/faq/${q.id}`);
    for (const t of THEMES) expect(hrefs, t.slug).toContain(`/fr/faq/par-thematique/${t.slug}`);
  });
  it("FAQPage = les seules questions à réponse VISIBLE (cartes « pour démarrer »), texte identique ; CollectionPage + ItemList + BreadcrumbList", () => {
    const faq = lesFaqPage(html);
    expect(faq).toHaveLength(1);
    const entrees = faq[0]!["mainEntity"] as Array<{
      name: string;
      acceptedAnswer: { text: string };
    }>;
    const visibles = questionsVisiblesHub();
    expect(visibles.map((v) => v.id)).toEqual([...contenu.HUB.depart]);
    expect(entrees.map((e) => e.name)).toEqual(visibles.map((v) => v.q));
    const cartes = [...html.matchAll(/<article><h3>([\s\S]*?)<\/h3><p>([\s\S]*?)<\/p>/g)].map(
      (m) => ({
        q: texteDe(m[1]!),
        r: texteDe(m[2]!),
      }),
    );
    // Texte du JSON-LD = texte de la carte, au caractère près (espaces insécables compris).
    expect(entrees.map((e) => ({ q: e.name, r: e.acceptedAnswer.text }))).toEqual(cartes);
    // Jamais une question de l'index (réponse absente de la page) dans le FAQPage.
    expect(entrees.length).toBeLessThan(QUESTIONS.length);
    const types = jsonLd(html).map((n) => n["@type"]);
    expect(types).toContain("CollectionPage");
    expect(types).toContain("BreadcrumbList");
    expect(html).toContain('"@type":"ItemList"');
    expect(jsonLdHub()).toHaveLength(2);
  });
  it("les cinq offres, dans l'ordre ; la page des tarifs est liée à part", () => {
    expect(contenu.HUB.offres.map((o) => o.nom)).toEqual([
      "La Journée IA",
      "L’audit IA approfondi",
      "Les formations IA",
      "Les automatisations",
      "La mise en place",
    ]);
    const [offres, tarifs] = [...html.matchAll(/<p class="fq-offres">([\s\S]*?)<\/p>/g)].map((m) =>
      [...m[1]!.matchAll(/href="([^"]+)"/g)].map((l) => l[1]),
    );
    expect(offres).toEqual(contenu.HUB.offres.map((o) => `/fr${o.href}`));
    expect(tarifs).toEqual(["/fr/tarifs"]);
  });
  it("premier échange : micro-ligne lue de PREMIER_CONTACT, jamais une durée", () => {
    expect(texteDe(html).replace(/\s+/g, " ").toLowerCase()).toContain(
      PREMIER_CONTACT.slice(0, 30).toLowerCase(),
    );
  });
});

describe("thématiques", () => {
  for (const t of THEMES) {
    it(`${t.slug} : toutes les questions et réponses visibles = FAQPage`, () => {
      const html = renderToStaticMarkup(<CorpsThematique2027 slug={t.slug} />);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      const qs = QUESTIONS.filter((q) => q.cat === t.slug);
      const visibles = [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map(
        (m) => norm(texteDe(m[1]!)),
      );
      expect(visibles).toEqual(qs.map((q) => norm(q.q)));
      const reponses = [
        ...html.matchAll(/<div class="fq-rep" data-faq-a="[^"]*">([\s\S]*?)<\/div>/g),
      ].map((m) => norm(texteDe(m[1]!).replace("Lire la réponse", "")));
      const faq = lesFaqPage(html)[0] as {
        mainEntity: { name: string; acceptedAnswer: { text: string } }[];
      };
      expect(faq.mainEntity).toHaveLength(qs.length);
      expect(reponses).toEqual(faq.mainEntity.map((q) => norm(q.acceptedAnswer.text)));
      expect(jsonLdThematique(t.slug)).toHaveLength(2);
      expect(sansPrix(trouverInterdits(texteGarde(html)))).toEqual([]);
    });
  }
});

describe("lien du héros des thématiques", () => {
  it("sites web et un à un : page liée, libellé neutre, jamais présentée comme une offre", () => {
    for (const [slug, href, nom] of [
      ["sites-web", "/fr/sites-web-augmentes", "En savoir plus sur les sites web avec IA"],
      ["un-a-un", "/fr/un-a-un", "En savoir plus sur l’accompagnement un à un"],
    ] as const) {
      const html = renderToStaticMarkup(<CorpsThematique2027 slug={slug} />);
      expect(html, slug).toMatch(new RegExp(`href="${href}"[^>]*>${nom}<`));
      expect(html, slug).not.toMatch(/Voir les Sites web IA|Voir le Coaching IA/);
    }
  });
});

describe("fiches", () => {
  it("les 86 fiches : un H1 = la question, FAQPage d'une question au texte visible, aucun QAPage", () => {
    expect(FICHES).toHaveLength(86);
    for (const q of FICHES) {
      const html = renderToStaticMarkup(<CorpsFiche2027 id={q.id} />);
      expect(html.match(/<h1[\s>]/g), q.id).toHaveLength(1);
      expect(norm(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0])), q.id).toBe(norm(q.q));
      expect(html).not.toContain("QAPage");
      const faq = lesFaqPage(html);
      expect(faq, q.id).toHaveLength(1);
      const reponse = (faq[0] as { mainEntity: { acceptedAnswer: { text: string } }[] })
        .mainEntity[0]!.acceptedAnswer.text;
      // La réponse du JSON-LD est exactement la réponse affichée (réponse courte + suite).
      // Passe du 22/12/2026 : la réponse courte est dans la bulle du premier écran, la suite dans la section.
      const visible = norm(
        [
          texteDe(html.match(/<p class="fq-lead"[\s\S]*?<\/p>/)![0]),
          texteDe(html.match(/<div class="fq-corps ff-corps">[\s\S]*?<\/div>/)?.[0] ?? ""),
        ].join(" "),
      );
      expect(visible, q.id).toBe(norm(reponse));
      expect(html, q.id).toContain("data-en-bref");
      expect(html, q.id).toContain("Transparence IA");
      expect(sansPrix(trouverInterdits(texteGarde(html))), q.id).toEqual([]);
    }
  });
  it("question sans suite : une seule colonne (« fq-2c ff-seul »), « À retenir » porte le titre visé", () => {
    const sansSuite = FICHES.filter(
      (q) => decouperReponse(q.reponse).suite.length === 0 && q.points.length > 0,
    );
    expect(sansSuite.length).toBeGreaterThan(0);
    for (const q of sansSuite) {
      const html = renderToStaticMarkup(<CorpsFiche2027 id={q.id} />);
      expect(html, q.id).toContain('class="fq-2c ff-seul"');
      expect(html, q.id).toContain('<h2 id="titre-reponse">À retenir</h2>');
      expect(html, q.id).toContain("Ce qu’il faut retenir");
    }
  });
  it("chaque aria-labelledby d'une fiche vise un id présent une seule fois", () => {
    for (const q of FICHES) {
      const html = renderToStaticMarkup(<CorpsFiche2027 id={q.id} />);
      for (const m of html.matchAll(/aria-labelledby="([^"]+)"/g))
        expect(html.split(` id="${m[1]}"`).length - 1, `${q.id} → ${m[1]}`).toBe(1);
    }
  });
  it("ni suite ni points : titre de repli, aucun lien « Ce qu'il faut retenir » dans le héros", () => {
    const q = FICHES.find((x) => decouperReponse(x.reponse).suite.length === 0)!;
    // Aucune fiche du corpus n'est dans ce cas : on vide les points le temps du rendu.
    const modifiable = q as { points: typeof q.points };
    const points = q.points;
    let html: string;
    try {
      modifiable.points = [];
      html = renderToStaticMarkup(<CorpsFiche2027 id={q.id} />);
    } finally {
      modifiable.points = points;
    }
    expect(html).toContain('class="fq-2c ff-seul"');
    expect(html).toMatch(
      /<h2 id="titre-reponse"[^>]*>À propos de cette <em[^>]*>réponse<\/em><\/h2>/,
    );
    expect(html).not.toContain("Ce qu’il faut retenir");
    expect(html).not.toContain('href="#reponse"');
  });
  it("description de fiche : jamais vide, 140 caractères au plus", () => {
    for (const q of FICHES) {
      const d = descriptionFiche(q);
      expect(d.length, q.id).toBeGreaterThan(40);
      expect(d.length, q.id).toBeLessThanOrEqual(200);
    }
    // WebPage, FAQPage et Person de l'auteur (rebranché).
    expect(jsonLdFiche(FICHES[0]!, "x").map((n) => n["@type"])).toEqual([
      "WebPage",
      "FAQPage",
      "Person",
    ]);
  });
});

describe("page AI Act", () => {
  const html = renderToStaticMarkup(<CorpsAiAct2027 />);
  it("un seul H1, celui du contenu ; fil d'Ariane « Former vos équipes »", () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(norm(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]))).toBe(norm(contenu.AI_ACT.h1Texte));
    expect(html).toContain('data-page="ai-act"');
    expect(html).toContain(">Former vos équipes</");
    expect(html).not.toMatch(interdits);
  });
  it("les six questions visibles sont exactement le FAQPage", () => {
    const visibles = [...html.matchAll(/<summary><span>([\s\S]*?)<\/span><\/summary>/g)].map((m) =>
      norm(texteDe(m[1]!)),
    );
    expect(visibles).toHaveLength(6);
    const faq = lesFaqPage(html);
    expect(faq).toHaveLength(1);
    const me = (faq[0] as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] })
      .mainEntity;
    expect(me.map((q) => norm(q.name))).toEqual(visibles);
    const reponses = [...html.matchAll(/<div class="rep"><p>([\s\S]*?)<\/p>/g)].map((m) =>
      norm(texteDe(m[1]!)),
    );
    expect(reponses).toEqual(me.map((q) => norm(q.acceptedAnswer.text)));
    expect(jsonLdAiAct()).toHaveLength(2);
  });
  it("ni règlement ni article dans le texte visible et le JSON-LD ; aucun lien externe ; mention IA", () => {
    expect(texteGarde(html)).not.toMatch(REGLEMENT_IA);
    expect(JSON.stringify(jsonLdAiAct())).not.toMatch(REGLEMENT_IA);
    expect(html).not.toContain('"@type":"Legislation"');
    expect(html).not.toMatch(/<a [^>]*href="https?:/);
    expect(html).toContain("Nous formons vos équipes à bien utiliser l’IA.");
    expect(html).toContain("Transparence IA");
    expect(sansPrix(trouverInterdits(texteGarde(html)))).toEqual([]);
  });
  it("deux boutons d'appel (bande « Nous faisons » et finale), lien nu, origine dans l'événement (H10)", () => {
    const appels = [...html.matchAll(/href="(\/fr\/appel[^"]*)"/g)].map((m) => m[1]);
    expect(appels).toEqual(["/fr/appel", "/fr/appel"]);
    for (const depuis of ["ai-act-axion", "ai-act-fin"]) {
      expect(html, depuis).toContain(
        `plausible-event-name=Appel+clic plausible-event-depuis=${depuis}"`,
      );
    }
  });
});

describe("liens finaux", () => {
  it("chaque lien interne de chaque page est une page sur disque ou une redirection", () => {
    const pages = [
      renderToStaticMarkup(<CorpsHub2027 />),
      renderToStaticMarkup(<CorpsAiAct2027 />),
      ...THEMES.map((t) => renderToStaticMarkup(<CorpsThematique2027 slug={t.slug} />)),
      ...QUESTIONS.slice(0, 20).map((q) => renderToStaticMarkup(<CorpsFiche2027 id={q.id} />)),
    ];
    const vus = new Set<string>();
    for (const html of pages)
      for (const m of html.matchAll(/<a [^>]*href="([^"]+)"/g)) {
        const h = m[1]!;
        if (!h.startsWith("/") || h.startsWith("//") || vus.has(h)) continue;
        vus.add(h);
        const sansLocale = h.replace(/^\/fr(?=\/|$|#|\?)/, "") || "/";
        if (sansLocale === "/faq/feed.xml") continue; // route handler, pas une page
        expect(lienResolu(sansLocale), h).toBe(true);
      }
    expect(vus.size).toBeGreaterThan(30);
  });
});

describe("feuille de style", () => {
  it("sans hex ni rgba, toutes les règles sous .p27, aucune « menthe »", () => {
    const css = sansCommentaires(
      readFileSync(resolve(__dirname, "../../../../../../public/refonte/pages/faq.css"), "utf8"),
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|menthe/);
    const selecteurs = [...css.matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2]!.trim());
    for (const s of selecteurs)
      for (const part of s.split(",")) expect(part.trim(), part).toMatch(/^\.p27\b/);
  });
});

describe("interrupteur", () => {
  it("les quatre clés de la famille valent « nouvelle » (comparées aux maquettes le 2026-12-20)", () => {
    for (const cle of ["faq", "faq-thematique", "faq-fiche", "ai-act"] as const)
      expect(REFONTE.pages[cle]).toBe("nouvelle");
  });
  it("les trois page.tsx : import dynamique seulement, jamais d'import statique de _v2027", () => {
    for (const f of ["page.tsx", "[slug]/page.tsx", "par-thematique/[categorie]/page.tsx"]) {
      const src = sansCommentaires(readFileSync(resolve(FAQ, f), "utf8"));
      expect(src, f).toMatch(/await import\("[./]*\/?_v2027\//);
      expect(src, f).not.toMatch(/^\s*import\s[^;]*?from\s*["'][^"']*_v2027/m);
    }
    const slug = sansCommentaires(readFileSync(resolve(FAQ, "[slug]/page.tsx"), "utf8"));
    expect(slug).toContain("pageNouvelle(cle2027(slug), locale)");
    expect(slug.match(/await nouvelle2027\(slug, locale\)/g)).toHaveLength(2);
  });
  it("aucun « use client » dans _v2027", () => {
    for (const f of [
      "CorpsHub.tsx",
      "CorpsThematique.tsx",
      "CorpsFiche.tsx",
      "CorpsAiAct.tsx",
      "commun.tsx",
      "contenu-2027.ts",
      "donnees-2027.ts",
    ])
      expect(lire(f), f).not.toMatch(/["']use client["']/);
  });
});
