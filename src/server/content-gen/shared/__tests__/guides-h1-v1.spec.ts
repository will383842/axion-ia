import { afterEach, describe, expect, it, vi } from "vitest";
import { guidesH1V1Allume, MARQUEUR_ETAPE_GUIDE, traiterH1DuModele } from "../guides-h1-v1";
import { sanitizeContentGenHtml } from "../html-sanitizer";

const TITRE = "L'IA : gagner du temps à l'atelier";

afterEach(() => vi.unstubAllEnvs());

describe("guidesH1V1Allume", () => {
  it.each(["", "1", "TRUE", "True", " true", "false"])("« %s » : éteint", (v) => {
    vi.stubEnv("CONTENU_GUIDES_H1_V1", v);
    expect(guidesH1V1Allume()).toBe(false);
  });
  it("absent : éteint ; « true » : allumé, relu à chaque appel", () => {
    vi.stubEnv("CONTENU_GUIDES_H1_V1", undefined);
    expect(guidesH1V1Allume()).toBe(false);
    vi.stubEnv("CONTENU_GUIDES_H1_V1", "true");
    expect(guidesH1V1Allume()).toBe(true);
  });
});

describe("traiterH1DuModele", () => {
  const traiter = (html: string, titres: Array<string | undefined> = [TITRE]) =>
    traiterH1DuModele(html, titres);

  it("H1 égal au titre (casse, accents, ponctuation, espaces, entités) : retiré", () => {
    expect(
      traiter(
        '<p>a</p><H1 class="x">  L’IA&nbsp;: GAGNER du <em>temps</em> a l&#39;atelier !</H1 ><p>b</p>',
      ),
    ).toBe("<p>a</p><p>b</p>");
  });
  it("H1 différent : passé en h2, attributs et contenu gardés", () => {
    expect(traiter('<h1 id="t" data-x="a>b">Un <strong>autre</strong> titre</h1><p>b</p>')).toBe(
      '<h2 id="t" data-x="a>b">Un <strong>autre</strong> titre</h2><p>b</p>',
    );
  });
  it("H1 sans texte : le contenu reste, sans titre", () => {
    expect(traiter('<h1><img src="/i.png" alt=""></h1><h1>  </h1><p>b</p>')).toBe(
      '<img src="/i.png" alt="">  <p>b</p>',
    );
  });
  it("H1 égal au titre mais avec une image : passé en h2", () => {
    const contenu = `<img src="/i.png" alt="a">${TITRE}`;
    expect(traiter(`<h1>${contenu}</h1>`)).toBe(`<h2>${contenu}</h2>`);
  });
  it("H1 non fermé : inchangé, même suivi d'un H1 fermé", () => {
    expect(traiter(`<h1>${TITRE}<p>b</p>`)).toBe(`<h1>${TITRE}<p>b</p>`);
    expect(traiter(`<h1>Début<p>b</p><h1>${TITRE}</h1>`)).toBe("<h1>Début<p>b</p>");
  });
  it("deux H1 : chacun selon sa règle", () => {
    expect(traiter(`<h1>${TITRE}</h1><h1>Autre</h1>`)).toBe("<h2>Autre</h2>");
  });
  it("plusieurs titres : égal à l'un d'eux suffit", () => {
    expect(traiter("<h1>Ma question ?</h1>", [TITRE, "Ma question"])).toBe("");
  });
  it("titre absent ou vide : jamais égal", () => {
    expect(traiter("<h1>Un titre</h1>", [undefined, ""])).toBe("<h2>Un titre</h2>");
    expect(traiter("<h1>???</h1>", ["", "!"])).toBe("<h2>???</h2>");
    expect(traiter("<h1>Un titre</h1>", [])).toBe("<h2>Un titre</h2>");
  });
  it("entité numérique hors bornes : pas d'erreur, passé en h2", () => {
    expect(traiter("<h1>A &#99999999;</h1>")).toBe("<h2>A &#99999999;</h2>");
  });
  it("corps sans H1 : inchangé", () => {
    const html = "<h2>Un</h2>\n<p>deux &nbsp; trois</p>";
    expect(traiter(html)).toBe(html);
  });
  it("le marqueur d'étape traverse l'assainisseur", () => {
    const h2 = `<h2 id="etape-1" ${MARQUEUR_ETAPE_GUIDE}>Étape 1</h2>`;
    expect(sanitizeContentGenHtml(h2)).toContain(MARQUEUR_ETAPE_GUIDE);
  });
});

describe("traiterH1DuModele — entités", () => {
  it.each([
    ["Cadrer &ndash; tester", "Cadrer – tester"],
    ["Cadrer &mdash; tester", "Cadrer — tester"],
    ["L&rsquo;IA &lsquo;utile&rsquo;", "L'IA 'utile'"],
    ["&laquo;&nbsp;Agir&nbsp;&raquo; &hellip;", "« Agir » …"],
    [
      "&Eacute;quipe d&eacute;j&agrave; pr&ecirc;te &agrave; Orl&eacute;ans",
      "Équipe déjà prête à Orléans",
    ],
    [
      "Fa&ccedil;on na&iuml;ve, o&ugrave; l&rsquo;&oelig;uvre co&ucirc;te",
      "Façon naïve, où l'œuvre coûte",
    ],
    ["&ldquo;Ma&icirc;triser&rdquo; 5&nbsp;&euro; &times; 2", "“Maîtriser” 5 € × 2"],
    ["L&#8217;IA &#x2013; &#X00E9;tape", "L'IA – étape"],
  ])("H1 « %s » répète le titre : retiré", (h1, titre) => {
    expect(traiterH1DuModele(`<h1>${h1}</h1><p>b</p>`, [titre])).toBe("<p>b</p>");
  });
  it("entité inconnue ou nom d'objet : laissée telle quelle, sans erreur", () => {
    expect(traiterH1DuModele("<h1>A &constructor; B</h1>", ["A B"])).toBe(
      "<h2>A &constructor; B</h2>",
    );
  });
});

describe("traiterH1DuModele — temps sur HTML hostile (400 000 caractères)", () => {
  const rempli = (motif: string) => motif.repeat(Math.ceil(400_000 / motif.length));
  it.each([
    ["`<h1 ` jamais fermés", rempli("<h1 ")],
    ["`<h1>` jamais fermés", rempli("<h1>")],
    ["`<h1 a=` au guillemet ouvert", `<h1 a="${rempli("<h1 ")}`],
    ["guillemets alternés", rempli(`<h1 a="'`)],
    ["`</h1` sans chevron", `<h1>${rempli("</h1 ")}`],
    ["H1 rempli de `<`", `<h1>${rempli("<")}</h1>`],
    ["H1 rempli de `<p `", `<h1>${rempli("<p ")}</h1>`],
    ["H1 rempli de `<script`", `<h1>${rempli("<script")}</h1>`],
    ["H1 rempli de `<style>`", `<h1>${rempli("<style>")}</h1>`],
  ])("%s : moins de 500 ms", (_cas, html) => {
    const debut = performance.now();
    traiterH1DuModele(html, ["Un titre"]);
    expect(performance.now() - debut).toBeLessThan(500);
  });
});
