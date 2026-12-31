import { describe, expect, it } from "vitest";
import { GABARITS_2027 } from "@/app/[locale]/blog/_v2027/gabarits";
import { preparerGuide2027 } from "@/app/[locale]/blog/_v2027/gabarits/guide";

const URL_PAGE = "https://axion-ia.com/fr/blog/x";
const entree = (html: string) => ({
  html,
  titre: "Répondre à un appel d’offres avec l’IA",
  categorySlug: null,
  villeNom: null,
  pageUrl: URL_PAGE,
});
const h2 = (id: string, t: string) => `<h2 id="${id}">${t}</h2><p>texte ${id}</p>`;
const enBref =
  "<p data-en-bref>Relire le cahier des charges, retrouver vos anciennes réponses et rédiger un premier jet : l’IA aide à préparer le dossier d’un appel d’offres, mais vous gardez la main sur les prix, les engagements et les références, et une personne relit tout avant l’envoi.</p>";
const etape = (n: number, t: string) => h2(`step-${n}`, `Étape ${n} : ${t}`);

const guide4 =
  "<h1>Titre</h1>" +
  enBref +
  h2("intro", "Ce qu’elle fait") +
  etape(1, "lister les exigences") +
  etape(2, "rassembler vos réponses passées") +
  etape(3, "faire rédiger un premier jet") +
  etape(4, "faire relire par une personne") +
  h2("verif", "À vérifier avant d’envoyer") +
  h2("fin", "Pour finir");

const tout = (s: ReturnType<typeof preparerGuide2027>) =>
  s.blocs.map((b) => (b.type === "html" ? b.html : "")).join("");
const mots = (h: string) =>
  h
    .replace(/<[^>]*>/g, "")
    .trim()
    .split(/\s+/).length;

describe("gabarit v2027 Guide", () => {
  it("est branché sur la clé guide", () => {
    expect(GABARITS_2027.guide).toBe(preparerGuide2027);
  });

  it("étapes en H3 id=etape-n, texte conservé, aucun H1, encadré À vérifier", () => {
    const s = preparerGuide2027(entree(guide4));
    const sortie = tout(s);
    expect(s.feuille).toBe("blog-gabarit-guide");
    for (let n = 1; n <= 4; n++) {
      expect(sortie).toContain(`<h3 id="etape-${n}">Étape ${n} : `);
      expect(sortie).toContain(`texte step-${n}`);
    }
    for (const t of ["Ce qu’elle fait", "texte intro", "Pour finir", "À vérifier avant d’envoyer"])
      expect(sortie).toContain(t);
    expect(sortie).not.toMatch(/<h1\b/);
    expect(sortie).toContain('<ol class="g-et">');
    expect(sortie).toContain('<section class="g-ver"');
  });

  it("[data-en-bref] garde de 40 à 60 mots", () => {
    const sortie = tout(preparerGuide2027(entree(guide4)));
    const m = /<p data-en-bref>([\s\S]*?)<\/p>/.exec(sortie);
    expect(m).not.toBeNull();
    const n = mots(m?.[1] ?? "");
    expect(n).toBeGreaterThanOrEqual(40);
    expect(n).toBeLessThanOrEqual(60);
  });

  it("HowTo : 4 HowToStep avec name, text, url #etape-n, sans durée ni coût", () => {
    const [howTo] = preparerGuide2027(entree(guide4)).jsonLdEnPlus as Record<string, unknown>[];
    expect(howTo?.["@type"]).toBe("HowTo");
    const steps = howTo?.["step"] as Record<string, string>[];
    expect(steps).toHaveLength(4);
    steps.forEach((st, i) => {
      expect(st["@type"]).toBe("HowToStep");
      expect(st["name"]).toBe(
        `Étape ${i + 1} : ${["lister les exigences", "rassembler vos réponses passées", "faire rédiger un premier jet", "faire relire par une personne"][i]}`,
      );
      expect(st["text"]).toBe(`texte step-${i + 1}`);
      expect(st["url"]).toBe(`${URL_PAGE}#etape-${i + 1}`);
    });
    const json = JSON.stringify(howTo);
    expect(json).not.toContain("totalTime");
    expect(json).not.toContain("estimatedCost");
  });

  it("moins de 3 étapes : aucun HowTo, texte conservé", () => {
    const html = h2("a", "Intro") + etape(1, "un") + etape(2, "deux");
    const s = preparerGuide2027(entree(html));
    expect(s.jsonLdEnPlus).toEqual([]);
    expect(tout(s)).toContain("Étape 2 : deux");
  });

  it("sans étape : corps conservé, aucune liste d’étapes", () => {
    const s = preparerGuide2027(entree("<p>Seul.</p>"));
    expect(tout(s)).toBe("<p>Seul.</p>");
    expect(s.jsonLdEnPlus).toEqual([]);
  });

  it("aucun use client", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync("src/app/[locale]/blog/_v2027/gabarits/guide.tsx", "utf8");
    expect(src).not.toContain("use client");
    expect(src).not.toContain("article-v2");
  });

  it("un H2 « Les étapes » précède le premier H3 d’étape", () => {
    const sortie = tout(preparerGuide2027(entree(guide4)));
    const iH2 = sortie.indexOf('<h2 id="les-etapes">Les étapes</h2>');
    expect(iH2).toBeGreaterThan(-1);
    expect(iH2).toBeLessThan(sortie.indexOf('<h3 id="etape-1">'));
    expect(sortie.match(/<h2 id="les-etapes"/g)).toHaveLength(1);
  });

  it("« À vérifier » en 4e position : chaque bloc garde ses <section> équilibrées", () => {
    const html =
      h2("a", "Pourquoi") +
      h2("b", "Avant de commencer") +
      etape(1, "un") +
      h2("verif", "À vérifier avant d’envoyer") +
      etape(2, "deux") +
      etape(3, "trois") +
      h2("fin", "Pour finir");
    const s = preparerGuide2027(entree(html));
    for (const b of s.blocs) {
      if (b.type !== "html") continue;
      expect((b.html.match(/<section\b/g) ?? []).length).toBe(
        (b.html.match(/<\/section>/g) ?? []).length,
      );
    }
    // le numéro de section est DANS l'encadré, avec le titre
    expect(tout(s)).toMatch(
      /<section class="g-ver"[^>]*><div class="num-section">[\s\S]*?<h2 id="verif"/,
    );
  });

  it("« À vérifier » après une autre section : l'encadré ne prend que sa propre section", () => {
    const html =
      etape(1, "un") +
      etape(2, "deux") +
      h2("donnees", "Les données") +
      h2("verif", "À vérifier avant d’envoyer");
    const encadre = /<section class="g-ver"[\s\S]*?<\/section>/.exec(
      tout(preparerGuide2027(entree(html))),
    )?.[0];
    expect(encadre).toContain("À vérifier");
    expect(encadre).not.toContain("Les données");
  });
});

describe("ancien guide sans <h2> « Étape n » : la liste numérotée devient les étapes", () => {
  const OL =
    "<ol><li>Relevez les temps.</li><li>Comparez <b>deux</b> devis.</li><li>Notez.</li></ol>";
  const html =
    '<p>Contexte.</p><h2 id="faire">Comment faire ?</h2>' +
    OL +
    '<h2 id="sources">Sources</h2><ol><li>a</li><li>b</li><li>c</li></ol>';
  const rendu = (h: string) =>
    preparerGuide2027({
      html: h,
      titre: "T",
      categorySlug: null,
      villeNom: null,
      pageUrl: "https://axion-ia.com/fr/blog/x",
    });
  const texte = (h: string) =>
    rendu(h)
      .blocs.map((b) => (b.type === "html" ? b.html : ""))
      .join("");

  it("habille sur place la première liste, texte identique, sans HowTo", () => {
    const h = texte(html);
    expect(h).toContain('<ol class="g-et"><li>Relevez les temps.</li><li>Comparez <b>deux</b>');
    expect(h.split('class="g-et"')).toHaveLength(2);
    expect(h).toContain(OL.replace("<ol>", '<ol class="g-et">'));
    expect(rendu(html).jsonLdEnPlus).toEqual([]);
  });

  it.each([
    ["deux points", "<h2>A</h2><ol><li>a</li><li>b</li></ol>"],
    ["sources", "<h2>Sources</h2><ol><li>a</li><li>b</li><li>c</li></ol>"],
    ["à vérifier", "<h2>À vérifier</h2><ol><li>a</li><li>b</li><li>c</li></ol>"],
    ["FAQ", "<h2>Questions fréquentes</h2><ol><li>a</li><li>b</li><li>c</li></ol>"],
    ["liste imbriquée", "<ul><li><ol><li>a</li><li>b</li><li>c</li></ol></li></ul>"],
    ["encadré", '<aside class="callout"><ol><li>a</li><li>b</li><li>c</li></ol></aside>'],
    ["numérotation propre", '<ol start="4"><li>a</li><li>b</li><li>c</li></ol>'],
  ])("aucune liste habillée : %s", (_cas, h) => {
    expect(texte(h)).not.toContain("g-et");
  });

  it("avec des <h2> « Étape n », les listes du corps restent telles quelles", () => {
    const h = texte(`<h2>Étape 1 : cadrer</h2>${OL}`);
    expect(h).toContain(OL);
    expect(h.split('class="g-et"')).toHaveLength(2);
  });
});
