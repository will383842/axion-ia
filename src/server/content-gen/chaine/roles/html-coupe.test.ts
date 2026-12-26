/** C44 : sortie du modèle coupée net dans un attribut (JSON valide, contenu perdu). */
import { describe, expect, it } from "vitest";
import { CompteurCout, estCorrectionGrave, type AppelModele, type Correction } from "./commun";
import {
  normaliserGuillemetsAttributs,
  raisonHtmlCoupe,
  raisonSectionCoupee,
  raisonTexteCoupe,
} from "./html-coupe";
import {
  PROMPT_REDACTEUR_SYSTEME,
  analyserArticle,
  redigerArticle,
  reecrireSections,
  type ArticleRedige,
  type EntreeRedaction,
} from "./redacteur";

describe("raisonHtmlCoupe", () => {
  it.each([
    ["<h2>Titre</h2><p data-aeo=", "attribut non fermé"],
    ['<h2>Titre</h2><p data-aeo="answer', "attribut non fermé"],
    ['<p data-aeo="answer>Texte</p><a href="/x">y</a>', "attribut non fermé"],
    ["<p data-aeo=>Texte</p>", "attribut non fermé"],
    ["<p>Texte</p><p", "balise non fermée"],
    ["<p>Texte</p><", "balise non fermée"],
    ["<p>Texte</p", "balise non fermée"],
    ["<p>Texte</p><!--apport:A", "commentaire non fermé"],
    ["<p>Texte", "balises non équilibrées"],
    ["<p><strong>Texte</p></strong>", "balises non équilibrées"],
  ])("%s", (html, raison) => expect(raisonHtmlCoupe(html)).toBe(raison));

  it.each([
    "",
    "Moins de < 5 % des cas, et 3 > 2.",
    '<p data-aeo="answer">Texte<br>suite<br/></p>',
    "<p data-aeo='answer'>L'été <a href=https://x.fr/a/>ici</a></p>",
    "<!--apport:A--><ul><li>Un</li><li>Deux</li></ul><!--/apport-->",
  ])("sain : %s", (html) => expect(raisonHtmlCoupe(html)).toBeNull());

  it("section sans texte hors du titre, texte vide", () => {
    expect(raisonSectionCoupee("<h2>Titre</h2>")).toBe("aucun texte sous le titre");
    expect(raisonSectionCoupee("<h2>Titre</h2><p> </p>")).toBe("aucun texte sous le titre");
    expect(raisonSectionCoupee("<h2>Titre</h2><p>Oui.</p>")).toBeNull();
    expect(raisonTexteCoupe("  ")).toBe("texte vide");
  });
});

it("guillemets simples des attributs rendus doubles, texte intact", () => {
  expect(
    normaliserGuillemetsAttributs(
      `<p data-aeo='answer'>L'été, d='x' et <a title="l'a='b'" href='/fr/a'>ici</a></p>`,
    ),
  ).toBe(`<p data-aeo="answer">L'été, d='x' et <a title="l'a='b'" href="/fr/a">ici</a></p>`);
});

const phrase =
  "Une équipe qui range ses dossiers avec méthode retrouve chaque pièce sans chercher et répond plus vite. ";
const long = phrase.repeat(3).trim();
const T0 = "Pourquoi ranger les dossiers ?";
const T1 = "Comment choisir une méthode ?";
const section = (titre: string, texte = long, q = '"') =>
  `<h2>${titre}</h2><p data-aeo=${q}answer${q}>${texte}</p><p>${long}</p>`;
const questions = ["A", "B", "C", "D"].map((l) => ({
  question: `Comment ranger le dossier ${l} ?`,
  origine: "search-console",
  reference: l,
}));
const entree = (faqPrevue: number[] = []) =>
  ({
    brief: { motCle: "ranger dossiers", intention: "information", questions },
    structure: {
      h1: "Ranger ses dossiers au bureau",
      planHn: [T0, T1].map((intitule) => ({ type: "informatif", intitule })),
      gabaritCible: "guide",
      liensInternes: ["/fr/audit"],
      fourchetteMots: { min: 10, max: 3000 },
      faqPrevue,
      angleUnique: "a",
    },
    faits: [],
    maintenant: new Date("2026-12-26T00:00:00Z"),
  }) as unknown as EntreeRedaction;
const e = entree();
const faq = questions.map((q) => ({ question: q.question, answer: long }));
const article = (bodyHtml = section(T0) + section(T1)): ArticleRedige => ({
  directAnswer: phrase.repeat(3).trim(),
  bodyHtml,
  faq,
  h1DansSortieBrute: false,
});
const appelant =
  (sortie: unknown): AppelModele =>
  async () => ({ texte: typeof sortie === "string" ? sortie : JSON.stringify(sortie), coutUsd: 0 });
const codes = (a: ArticleRedige) => analyserArticle(e, a).map((c) => c.probleme);

describe("première rédaction coupée : défaut de FOND", () => {
  it("corps coupé dans un attribut, à la section fautive", () => {
    const pb = analyserArticle(e, article(`${section(T0)}<h2>${T1}</h2><p data-aeo=`)).filter(
      (c) => c.probleme === "html_coupe",
    );
    expect(pb).toMatchObject([{ section: 1 }]);
    expect(estCorrectionGrave(pb[0]!)).toBe(true);
    // Coupée au milieu, la section suivante est intacte.
    expect(
      analyserArticle(e, article(`<h2>${T0}</h2><p data-aeo=${section(T1)}`)).filter(
        (c) => c.probleme === "html_coupe",
      ),
    ).toMatchObject([{ section: 0 }]);
  });

  it("corps sain, ou sections enveloppées dans un conteneur équilibré : rien", () => {
    expect(codes(article())).not.toContain("html_coupe");
    const enveloppe = `<section>${section(T0)}</section><section>${section(T1)}</section>`;
    expect(codes(article(enveloppe))).not.toContain("html_coupe");
  });
});

describe("réécriture coupée : l'ancienne version est gardée", () => {
  const c = (s: Correction["section"]): Correction => ({
    section: s,
    probleme: "chiffre_hors_dossier",
    attendu: "Retirer",
  });
  const reecrire = async (sortie: unknown, demandes: Correction[], x = e) => {
    const r = await reecrireSections(x, article(), demandes, appelant(sortie), new CompteurCout());
    if (r.verdict !== "redige") throw new Error(r.raison);
    return r;
  };

  it.each([
    // La sortie réelle : le guillemet d'attribut a fermé la chaîne JSON.
    ["attribut", `{"sections":[{"index":0,"html":"<h2>${T0}</h2><p data-aeo="}]}`, "attribut"],
    [
      "balises",
      { sections: [{ index: 0, html: `<h2>${T0}</h2><p>${long}` }] },
      "balises non équilibrées",
    ],
    ["titre seul", { sections: [{ index: 0, html: `<h2>${T0}</h2>` }] }, "aucun texte"],
  ])("%s", async (_n, sortie, raison) => {
    const r = await reecrire(sortie, [c(0)]);
    expect(r.article.bodyHtml).toBe(article().bodyHtml);
    expect(r.reecrituresRefusees).toEqual([
      { section: 0, raison: expect.stringContaining(raison) },
    ]);
  });

  it("une section coupée ne fait pas perdre l'autre", async () => {
    const neuve = section(T1, `Nouveau texte. ${long}`);
    const r = await reecrire(
      {
        sections: [
          { index: 0, html: `<h2>${T0}</h2><p data-aeo=` },
          { index: 1, html: neuve },
        ],
      },
      [c(0), c(1)],
    );
    expect(r.article.bodyHtml).toBe(section(T0) + neuve);
  });

  it.each(["", "   ", "<p "])("réponse directe rendue « %s »", async (directAnswer) => {
    const r = await reecrire({ directAnswer }, [c("directAnswer")]);
    expect(r.article.directAnswer).toBe(article().directAnswer);
    expect(r.reecrituresRefusees).toMatchObject([{ section: "directAnswer" }]);
  });

  it("FAQ vide, ou une réponse vide", async () => {
    for (const rendue of [[], faq.map((f, i) => (i === 2 ? { ...f, answer: " " } : f))]) {
      const r = await reecrire({ faq: rendue }, [c("faq")], entree([0, 1, 2, 3]));
      expect(r.article.faq).toEqual(faq);
      expect(r.reecrituresRefusees).toMatchObject([{ section: "faq" }]);
    }
  });

  it("réécriture saine : aucune trace de refus", async () => {
    const r = await reecrire({ sections: [{ index: 0, html: section(T0) }] }, [c(0)]);
    expect(r.reecrituresRefusees).toBeUndefined();
  });
});

describe("guillemets simples demandés au rédacteur", () => {
  it("article en guillemets simples : même analyse, rendu en guillemets doubles", async () => {
    const simple = section(T0, long, "'") + section(T1, long, "'");
    const r = await redigerArticle(
      e,
      appelant({ directAnswer: long, bodyHtml: simple, faq: [] }),
      new CompteurCout(),
    );
    if (r.verdict !== "redige") throw new Error();
    expect(r.article.bodyHtml).toBe(article().bodyHtml);
    expect(codes(article(simple))).not.toContain("ouverture_absente");
  });

  it("consigne : guillemets simples partout, exemple sans chiffre", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("attributs entre guillemets simples");
    expect(PROMPT_REDACTEUR_SYSTEME).not.toMatch(/<[a-z][^>]*="/);
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("Un exemple se décrit sans aucun chiffre");
    // L'exception est bien celle que le code reconnaît (bloc d'hypothèses étiqueté en tête).
    const bloc = `<p>Hypothèses de calcul : 10 dossiers par jour, 40 € de l'heure.</p>`;
    expect(codes(article(section(T0) + section(T1) + bloc))).not.toContain("chiffre_hors_dossier");
  });
});

describe("FAQ vide : bilan rendu par la première rédaction", () => {
  it.each([
    ["brief trop court", [0, 1], faq.slice(0, 2), { prevues: 2, rendues: 2, reconnues: 2 }],
    ["rien rendu", [0, 1, 2, 3], [], { prevues: 4, rendues: 0, reconnues: 0 }],
  ])("%s", async (_n, prevues, rendues, bilanFaq) => {
    const r = await redigerArticle(
      entree(prevues),
      appelant({ directAnswer: long, bodyHtml: article().bodyHtml, faq: rendues }),
      new CompteurCout(),
    );
    expect(r).toMatchObject({ verdict: "redige", article: { faq: [] }, bilanFaq });
  });
});
