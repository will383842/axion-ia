/**
 * Refonte GEO lot 3 : questions de l'ancienne page remises en bas des pages v2027 (bloc « Autres questions »).
 *
 * Ce test tient quatre choses, pour toutes les pages servies par le composant commun `FaqRetrouvee` :
 *   1. le bloc est un repliable natif (`<details>` / `<summary>`), utilisable au clavier sans JavaScript ;
 *   2. aucun texte remis ne porte un mot écarté (liste de la consigne du 22/12 + registre commun) ;
 *   3. aucune question du bas ne répète une question du haut de la même page ;
 *   4. l'émetteur de FAQPage reçoit bien les questions du bas (une seule FAQPage = tout ce qui est visible).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { Faq } from "@/components/pages-2027/socle/Faq";
import { FaqRetrouvee } from "@/components/pages-2027/socle/FaqRetrouvee";
import { CorpsAPropos2027 } from "@/app/[locale]/a-propos/_v2027/Corps";
import { FAQ as FAQ_A_PROPOS } from "@/app/[locale]/a-propos/_v2027/contenu-2027";
import { FAQ_RETROUVEE_A_PROPOS } from "@/app/[locale]/a-propos/_v2027/faq-retrouvee-2027";
import { CorpsAuditHub2027 } from "@/app/[locale]/audit/_v2027/Corps";
import { HUB as HUB_AUDIT } from "@/app/[locale]/audit/_v2027/contenu-2027";
import { FAQ_RETROUVEE_AUDIT } from "@/app/[locale]/audit/_v2027/faq-retrouvee-2027";
import { CorpsFormationFiche2027 } from "@/app/[locale]/formations/_v2027/CorpsFiche";
import { CorpsFormations2027 } from "@/app/[locale]/formations/_v2027/CorpsHub";
import { FAQ_HUB } from "@/app/[locale]/formations/_v2027/contenu-2027";
import { FAQ_RETROUVEE_FORMATIONS } from "@/app/[locale]/formations/_v2027/faq-retrouvee-hub-2027";
import { listeSlugsFiches, preparerFiche } from "@/app/[locale]/formations/_v2027/fiche-donnees";
import { faqRetrouveeFiche, propre } from "@/app/[locale]/formations/_v2027/fiche-faq-retrouvee";
import { CorpsHub2027 } from "@/app/[locale]/implementation/_v2027/CorpsHub";
import { faqHub } from "@/app/[locale]/implementation/_v2027/contenu-2027";
import { FAQ_RETROUVEE_HUB } from "@/app/[locale]/implementation/_v2027/faq-retrouvee-2027";
import { CorpsJourneeIA2027 } from "@/app/[locale]/journee-ia/_v2027/Corps";
import { FAQ_VISIBLES } from "@/app/[locale]/journee-ia/_v2027/contenu-2027";
import { FAQ_RETROUVEE_JOURNEE } from "@/app/[locale]/journee-ia/_v2027/faq-retrouvee-2027";
import { CorpsMethodologie2027 } from "@/app/[locale]/methodologie/_v2027/Corps";
import { FAQ as FAQ_METHODE } from "@/app/[locale]/methodologie/_v2027/contenu-2027";
import { FAQ_RETROUVEE_METHODE } from "@/app/[locale]/methodologie/_v2027/faq-retrouvee-2027";

import { trouverInterdits } from "../outils/garde-valeurs";

type QR = { q: string; r: string };

const RACINE = resolve(__dirname, "../../../..");
const lire = (f: string) => readFileSync(resolve(RACINE, f), "utf8");

/** Interdits de la consigne du 22/12, en plus du registre commun (`garde-valeurs.ts`). */
const INTERDITS_CONSIGNE: ReadonlyArray<readonly [string, RegExp]> = [
  ["Diagnostic IA", /diagnostic\s+ia/i],
  ["garanti", /garanti/i],
  ["offert", /\boffert/i],
  ["Qualiopi", /qualiopi/i],
  ["certifié", /certifi[ée]/i],
  ["« Axion-IA » seul", /Axion-IA(?!\.com)/],
  ["AXION IA SAS", /axion\s+ia\s+sas/i],
  ["ETI", /\bETI\b/],
  ["grands groupes", /grands?\s+groupes?/i],
  ["interlocuteur unique", /interlocuteur\s+unique/i],
  ["Aucun gain garanti", /aucun\s+gain/i],
  [
    "délai de rapport",
    /rapport[^.]{0,40}\b(?:sous|en|dans les)\s+\d+\s*(?:jours?|h\b|heures?|semaines?)/i,
  ],
  ["prix par mois ou abonnement", /par\s+mois|\/\s?mois|mensuel|abonnement/i],
  ["lien d'appel avec paramètre", /\/appel\?/],
  [
    "durée de l'audit approfondi",
    /audit ia approfondi[^.]{0,80}\b\d+\s*(?:jours?|heures?|h\b|semaines?|€)/i,
  ],
  ["tiret long", /—/],
  ["apostrophe droite", /'/],
];

const sansPrixJournee = (liste: string[]) => liste.filter((n) => !n.includes("1 490"));

function controler(nom: string, questions: ReadonlyArray<QR>) {
  for (const { q, r } of questions) {
    const texte = `${q} ${r}`;
    for (const [libelle, motif] of INTERDITS_CONSIGNE)
      expect(motif.test(texte), `${nom} · ${libelle} · ${texte}`).toBe(false);
    expect(sansPrixJournee(trouverInterdits(texte)), `${nom} · ${texte}`).toEqual([]);
    expect(q.trim().endsWith("?"), `${nom} · ${q}`).toBe(true);
    const mots = r.trim().split(/\s+/).length;
    expect(mots, `${nom} · ${q} (${mots} mots)`).toBeGreaterThanOrEqual(15);
    expect(mots, `${nom} · ${q} (${mots} mots)`).toBeLessThanOrEqual(70);
  }
}

const PAGES: ReadonlyArray<{
  nom: string;
  haut: ReadonlyArray<QR>;
  bas: ReadonlyArray<QR>;
  attendu: number;
}> = [
  { nom: "/fr/audit", haut: HUB_AUDIT.faq, bas: FAQ_RETROUVEE_AUDIT, attendu: 4 },
  { nom: "/fr/implementation", haut: faqHub(), bas: FAQ_RETROUVEE_HUB, attendu: 2 },
  { nom: "/fr/journee-ia", haut: FAQ_VISIBLES, bas: FAQ_RETROUVEE_JOURNEE, attendu: 6 },
  { nom: "/fr/formations", haut: FAQ_HUB, bas: FAQ_RETROUVEE_FORMATIONS, attendu: 2 },
  { nom: "/fr/methodologie", haut: FAQ_METHODE, bas: FAQ_RETROUVEE_METHODE, attendu: 1 },
  { nom: "/fr/a-propos", haut: FAQ_A_PROPOS, bas: FAQ_RETROUVEE_A_PROPOS, attendu: 3 },
];

const sansEspaces = (t: string) => t.replace(/[\s\u00a0\u202f]+/g, "");

describe("composant FaqRetrouvee : un bloc replié, natif, en bas de page", () => {
  const questions: QR[] = [
    { q: "Première question ?", r: "Première réponse." },
    { q: "Deuxième question ?", r: "Deuxième réponse." },
  ];
  const html = renderToStaticMarkup(<FaqRetrouvee sujet="l’audit IA" questions={questions} />);

  it("un seul <details> de groupe, fermé par défaut, avec un <summary> qui dit ce qu'il contient", () => {
    expect(html).toMatch(/^<section class="p27-faq-plus" id="autres-questions"/);
    expect(html).toContain('aria-label="Autres questions sur l’audit IA"');
    expect(html.match(/<details class="p27-faq-plus-groupe">/g)).toHaveLength(1);
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toContain("<summary><span>Autres questions sur l’audit IA</span>");
  });

  it("chaque question est un <details name> natif : clavier et lecteur d'écran sans JavaScript", () => {
    expect(html.match(/<details name="autres-questions">/g)).toHaveLength(2);
    expect(html.match(/<summary data-faq-q="">/g)).toHaveLength(2);
    expect(html.match(/<p data-faq-a="">/g)).toHaveLength(2);
    expect(html).not.toMatch(/<script|onclick|tabindex|role="button"|hidden|display:\s*none/i);
    expect(html).not.toMatch(/<h[1-6]/);
  });

  it("aucune question : aucun bloc ; aucun JSON-LD émis par le bloc (la page a déjà sa FAQPage)", () => {
    expect(renderToStaticMarkup(<FaqRetrouvee sujet="x" questions={[]} />)).toBe("");
    expect(html).not.toContain("application/ld+json");
  });

  it("le fichier est un composant serveur, et sa feuille n'écrit ni couleur en dur ni masquage", () => {
    expect(lire("src/components/pages-2027/socle/FaqRetrouvee.tsx")).not.toMatch(
      /["']use client["']/,
    );
    const css = lire("public/refonte/socle-2027.css");
    const regles = css.slice(
      css.indexOf(".p27 .p27-faq-plus {"),
      css.indexOf("/* Fil d'Ariane */"),
    );
    expect(regles.length).toBeGreaterThan(400);
    expect(regles).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    // Seul le triangle natif du navigateur est retiré (remplacé par « + » / « − ») : aucun contenu n'est masqué.
    const sansTriangle = regles.replace(/[^{}]*::-webkit-details-marker\s*\{[^}]*\}/g, "");
    expect(sansTriangle).not.toMatch(/display:\s*none|visibility:\s*hidden/);
    expect(regles).toMatch(/min-height:\s*48px/);
    for (const s of regles.matchAll(/(?:^|\})\s*([^{}@]+)\{/g))
      expect(s[1]!.trim(), s[1]).toMatch(/^\.p27\b/);
  });
});

describe("socle Faq : les questions du bas entrent dans la MÊME FAQPage, sans être affichées deux fois", () => {
  it("FAQPage = haut + bas, dans l'ordre ; le haut n'affiche que ses questions", () => {
    const haut: QR[] = [{ q: "Question du haut ?", r: "Réponse du haut." }];
    const bas: QR[] = [{ q: "Question du bas ?", r: "Réponse du bas." }];
    const html = renderToStaticMarkup(<Faq id="faq-test" questions={haut} enPlus={bas} />);
    expect(html.match(/<summary data-faq-q/g)).toHaveLength(1);
    const blocs = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ];
    expect(blocs).toHaveLength(1);
    const graphe = JSON.parse(blocs[0]![1]!) as { "@graph"?: unknown[] };
    const noeuds = (graphe["@graph"] ?? [graphe]) as {
      "@type": string;
      mainEntity: { name: string }[];
    }[];
    const faq = noeuds.filter((n) => n["@type"] === "FAQPage");
    expect(faq).toHaveLength(1);
    expect(faq[0]!.mainEntity.map((x) => x.name)).toEqual([
      "Question du haut ?",
      "Question du bas ?",
    ]);
  });
});

describe("textes remis, page par page", () => {
  for (const { nom, haut, bas, attendu } of PAGES) {
    it(`${nom} : ${attendu} question(s) remise(s), aucune forme écartée, aucune reprise du haut`, () => {
      expect(bas).toHaveLength(attendu);
      controler(nom, bas);
      const enHaut = new Set(haut.map((x) => sansEspaces(x.q)));
      for (const x of bas) expect(enHaut.has(sansEspaces(x.q)), `${nom} · ${x.q}`).toBe(false);
      expect(new Set(bas.map((x) => x.q)).size).toBe(bas.length);
    });
  }

  it("les six pages branchent le bloc ET passent la même liste à l'émetteur de FAQPage", () => {
    const fichiers: ReadonlyArray<readonly [string, string, string]> = [
      [
        "src/app/[locale]/audit/_v2027/Corps.tsx",
        "FAQ_RETROUVEE_AUDIT",
        "enPlus={FAQ_RETROUVEE_AUDIT}",
      ],
      [
        "src/app/[locale]/implementation/_v2027/CorpsHub.tsx",
        "FAQ_RETROUVEE_HUB",
        "enPlus={FAQ_RETROUVEE_HUB}",
      ],
      [
        "src/app/[locale]/formations/_v2027/CorpsHub.tsx",
        "FAQ_RETROUVEE_FORMATIONS",
        "enPlus={FAQ_RETROUVEE_FORMATIONS}",
      ],
      [
        "src/app/[locale]/methodologie/_v2027/Corps.tsx",
        "FAQ_RETROUVEE_METHODE",
        "enPlus={FAQ_RETROUVEE_METHODE}",
      ],
      [
        "src/app/[locale]/a-propos/_v2027/Corps.tsx",
        "FAQ_RETROUVEE_A_PROPOS",
        "enPlus={FAQ_RETROUVEE_A_PROPOS}",
      ],
      ["src/app/[locale]/formations/_v2027/CorpsFiche.tsx", "faqBas", "enPlus={faqBas}"],
    ];
    for (const [fichier, liste, emetteur] of fichiers) {
      const src = lire(fichier);
      expect(src, fichier).toContain(emetteur);
      expect(src, fichier).toMatch(new RegExp(`<FaqRetrouvee[^>]*questions=\\{${liste}\\}`));
      // Le bloc est le dernier contenu du corps : seuls une feuille, un JSON-LD ou la ligne « mise à jour » (`Maj`) le le suit.
      const apres = src.slice(src.lastIndexOf("<FaqRetrouvee"));
      const suite = apres.slice(apres.indexOf("/>") + 2, apres.indexOf("</CadrePage2027>"));
      expect(suite.replace(/<(?:JsonLd|FeuillePage2027|Maj)[^>]*\/>/g, "").trim(), fichier).toBe(
        "",
      );
    }
    // Journée IA : la FAQPage est faite par son propre fichier de données structurées.
    expect(lire("src/app/[locale]/journee-ia/_v2027/jsonld-2027.ts")).toContain(
      "[...FAQ_VISIBLES, ...FAQ_RETROUVEE_JOURNEE]",
    );
    expect(lire("src/app/[locale]/journee-ia/_v2027/Corps.tsx")).toMatch(
      /<FaqRetrouvee[^>]*questions=\{FAQ_RETROUVEE_JOURNEE\}/,
    );
  });
});

/** Questions du haut de page, telles que sur `main` avant ce lot : la maquette fait foi, aucune n'est déplacée en bas. */
const NOMBRE_EN_HAUT: Readonly<Record<string, number>> = {
  "/fr/audit": 7,
  "/fr/implementation": 7,
  "/fr/journee-ia": 8,
  "/fr/formations": 7,
  "/fr/methodologie": 7,
  "/fr/a-propos": 8,
};

describe("le haut des pages ne change pas : toutes ses questions y restent, avec leur repli d'origine", () => {
  /** Même question à la casse, à la ponctuation, aux espaces et aux apostrophes près. */
  const cleQuestion = (q: string) => q.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  const cles = (liste: ReadonlyArray<QR>) => liste.map((x) => cleQuestion(x.q));
  const questionsDe = (html: string) =>
    [...html.matchAll(/<summary data-faq-q="[^"]*">([\s\S]*?)<\/summary>/g)].map((m) =>
      cleQuestion(m[1]!.replace(/&#x27;/g, "'").replace(/&amp;/g, "&")),
    );

  function controlerRendu(
    nom: string,
    html: string,
    haut: ReadonlyArray<QR>,
    bas: ReadonlyArray<QR>,
  ) {
    expect(html.match(/data-faq-retrouvee/g), nom).toHaveLength(1);
    const coupe = html.indexOf("data-faq-retrouvee");
    expect(questionsDe(html.slice(0, coupe)), `${nom} · haut`).toEqual(cles(haut));
    expect(questionsDe(html.slice(coupe)), `${nom} · bas`).toEqual(cles(bas));
    const toutes = cles([...haut, ...bas]);
    expect(new Set(toutes).size, `${nom} · répétition`).toBe(toutes.length);
    const pages = [
      ...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    ]
      .map((m) => JSON.parse(m[1]!) as { "@graph"?: unknown[] })
      .flatMap((j) => (j["@graph"] ?? [j]) as { "@type": string; mainEntity: { name: string }[] }[])
      .filter((n) => n["@type"] === "FAQPage");
    expect(pages, nom).toHaveLength(1);
    expect(
      pages[0]!.mainEntity.map((x) => cleQuestion(x.name)),
      `${nom} · FAQPage`,
    ).toEqual(toutes);
  }

  /** Questions rangées dans le repli du téléphone (`libelle`), dans la partie haute de la page. */
  function dansLeRepli(html: string, libelle: string) {
    const haut = html.slice(0, html.indexOf("data-faq-retrouvee"));
    const morceaux = haut.split(`<summary>${libelle}</summary>`);
    expect(morceaux, libelle).toHaveLength(2);
    return questionsDe(morceaux[1]!).length;
  }

  const rendus: Readonly<Record<string, () => ReactElement | Promise<ReactElement>>> = {
    "/fr/audit": CorpsAuditHub2027,
    "/fr/implementation": CorpsHub2027,
    "/fr/journee-ia": CorpsJourneeIA2027,
    "/fr/formations": CorpsFormations2027,
    "/fr/methodologie": CorpsMethodologie2027,
    "/fr/a-propos": CorpsAPropos2027,
  };

  for (const { nom, haut, bas } of PAGES) {
    it(`${nom} : ${NOMBRE_EN_HAUT[nom]} questions en haut, FAQPage = haut + bas`, async () => {
      expect(haut).toHaveLength(NOMBRE_EN_HAUT[nom]!);
      controlerRendu(nom, renderToStaticMarkup(await rendus[nom]!()), haut, bas);
    });
  }

  it("les fiches formation : les questions de la fiche restent toutes en haut", () => {
    for (const slug of listeSlugsFiches()) {
      const d = preparerFiche(slug)!;
      const html = renderToStaticMarkup(<CorpsFormationFiche2027 slug={slug} />);
      controlerRendu(slug, html, d.faq, faqRetrouveeFiche(d));
      if (d.faq.length > 3)
        expect(dansLeRepli(html, "Plus de questions"), slug).toBe(d.faq.length - 3);
    }
  });

  it("repli d'origine : 3 questions d'emblée au téléphone (Journée IA, formations), 1 (mise en place)", async () => {
    const journee = renderToStaticMarkup(await CorpsJourneeIA2027());
    expect(journee).toContain('<details class="autres" id="autres-q">');
    expect(dansLeRepli(journee, "Autres questions")).toBe(8 - 3);
    expect(
      dansLeRepli(renderToStaticMarkup(await CorpsFormations2027()), "Plus de questions"),
    ).toBe(7 - 3);
    expect(renderToStaticMarkup(await CorpsHub2027())).toMatch(
      /<summary[^>]*>Autres questions<\/summary>/,
    );
  });

  it("le repli n'agit qu'au téléphone : dès 768 px, son titre est caché et ses questions sont visibles", () => {
    const css = lire("public/refonte/pages/journee-ia.css");
    expect(css).toMatch(
      /@media\(min-width:768px\)\{\.p27 \.autres>summary\{display:none\}\.p27 \.autres::details-content\{content-visibility:visible/,
    );
  });

  it("mise en place : le bloc du bas vient avant la ligne « mise à jour »", async () => {
    const html = renderToStaticMarkup(await CorpsHub2027());
    expect(html.lastIndexOf("mp-maj")).toBeGreaterThan(html.indexOf("data-faq-retrouvee"));
  });

  it("une fiche ne pose pas deux fois la même question sous deux formes", () => {
    const questions = (slug: string) => faqRetrouveeFiche(preparerFiche(slug)!).map((x) => x.q);
    expect(questions("ia-pour-bien-commencer").join()).not.toMatch(/Quel est le format|prérequis/);
    expect(questions("ia-pour-les-equipes").join()).not.toMatch(/Quels outils/);
    expect(questions("ia-pour-la-sante").join()).not.toMatch(/À qui s’adresse/);
    expect(questions("ia-pour-la-finance").join()).toMatch(/Quel est le format.*prérequis/);
  });
});

describe("fiches formation : questions de gabarit de l'ancienne fiche, une liste par fiche", () => {
  const fiches = listeSlugsFiches().map((slug) => {
    const d = preparerFiche(slug)!;
    return { slug, d, bas: faqRetrouveeFiche(d) };
  });

  it("chaque fiche retrouve au moins quatre questions, huit au plus, toutes conformes", () => {
    expect(fiches.length).toBeGreaterThanOrEqual(20);
    for (const { slug, d, bas } of fiches) {
      expect(bas.length, slug).toBeGreaterThanOrEqual(4);
      expect(bas.length, slug).toBeLessThanOrEqual(8);
      controler(slug, bas);
      const enHaut = new Set(d.faq.map((x) => sansEspaces(x.q.replace(/'/g, "’"))));
      for (const x of bas) expect(enHaut.has(sansEspaces(x.q)), `${slug} · ${x.q}`).toBe(false);
      expect(bas[0]!.q, slug).toMatch(
        /^Quelle différence entre la formation « .+ » et la Journée IA \?$/,
      );
    }
  });

  it("un sujet écarté est refusé dans l'intitulé comme dans la réponse", () => {
    const saine =
      "La session réunit vos équipes autour de leurs propres dossiers, avec des exercices choisis avec vous et une méthode commune à tout le groupe.";
    const q = "Comment se passe la session ?";
    expect(propre(q, saine)).toEqual({ q, r: saine });
    for (const intitule of [
      "Quel est le tarif de la session ?",
      "Le financement est-il possible ?",
      "Combien de temps faut-il prévoir ?",
      "Que dit l'AI Act ?",
    ])
      expect(propre(intitule, saine), intitule).toBeNull();
    expect(propre(q, `${saine} La formation est certifiée.`)).toBeNull();
  });

  it("aucune durée, aucun prix, aucun texte sur l'AI Act ne revient par ce bloc", () => {
    for (const { slug, bas } of fiches)
      for (const { q, r } of bas)
        expect(`${q} ${r}`, slug).not.toMatch(
          /\d\s*(?:h|heures?)\b|\b\d+\s*jours?\b|demi-journée|€|tarif|AI Act|article 4|OPCO|CPF/i,
        );
  });

  it("une question de gabarit n'est jamais la même sur deux fiches (elle nomme la formation)", () => {
    const toutes = fiches.flatMap(({ bas }) =>
      bas.filter((x) => /la formation « /.test(x.q)).map((x) => x.q),
    );
    expect(toutes.length).toBeGreaterThan(80);
    expect(new Set(toutes).size).toBe(toutes.length);
  });
});
