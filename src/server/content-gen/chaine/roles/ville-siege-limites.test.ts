import { describe, expect, it } from "vitest";
import { CompteurCout, peutSeReecrire, verifierReglesMarque, type AppelModele } from "./commun";
import { redigerArticle, type EntreeRedaction } from "./redacteur";
import type { StructureBrief } from "./strateg-brief";
import type { Brief } from "../../equipe/brief";

describe("ville_siege : jugé sur le texte sans balises en ligne ni espaces insécables", () => {
  it.each([
    "Nous intervenons uniquement à <strong>Grenoble</strong>.",
    "<p>Nous intervenons <em>uniquement</em> à Grenoble.</p>",
    "Nous intervenons <b>uniquement à</b> <i>Grenoble</i>.",
    'Nous intervenons seulement à <a href="https://axion-ia.com/fr/a-propos">Grenoble</a>.',
    '<p>formation exclusivement à <SPAN data-aeo="answer">Grenoble</SPAN></p>',
    "Nous intervenons uniquement à&nbsp;Grenoble.",
    "Nous intervenons uniquement\u00a0à\u202fGrenoble.",
    "Nous intervenons à <strong>Grenoble</strong>.",
  ])("refuse : %j", (texte) => {
    expect(verifierReglesMarque(texte)).toContain("ville_siege");
  });

  it.each([
    "Nous n'intervenons jamais uniquement à Grenoble.",
    "Nous ne travaillons plus seulement à Grenoble : partout en France.",
    "Nous n'intervenons <strong>jamais</strong> uniquement à Grenoble.",
    "Nous n'intervenons jamais&nbsp;uniquement à Grenoble.",
    "Une PME de <strong>Grenoble</strong> relance ses devis.",
    "Notre siège est à <strong>Grenoble</strong> et nous intervenons partout en France.",
  ])("accepte : %j", (texte) => {
    expect(verifierReglesMarque(texte)).not.toContain("ville_siege");
  });

  it("les autres motifs jugent toujours le texte brut", () => {
    expect(verifierReglesMarque("<s>990 €</s>")).toContain("prix_barre");
  });

  it.each([
    [
      "article ordinaire",
      "<p>Nous formons <strong>les équipes</strong> à&nbsp;Grenoble et ailleurs.</p>",
    ],
    ["balises en ligne jamais fermées", "<span <strong <em "],
    ["espaces après le mot d'exclusivité", "uniquement" + " ".repeat(1000)],
    ["espaces insécables", "uniquement&nbsp;"],
  ])("juge 1 Mo en moins de 500 ms : %s", (_nom, motif) => {
    const texte = motif.repeat(Math.ceil(1_000_000 / motif.length));
    const debut = performance.now();
    verifierReglesMarque(texte);
    expect(performance.now() - debut).toBeLessThan(500);
  });
});

const CONSIGNE =
  "ville_siege : garder le nom de la ville, retirer seulement l'idée d'exclusivité et dire que nous intervenons partout en France";

async function attendusDeMarque(bodyHtml: string) {
  const entree = {
    brief: { motCle: "x", questions: [], champSemantique: [], entites: [] } as unknown as Brief,
    structure: {
      h1: "Titre",
      planHn: [],
      faqPrevue: [],
      liensInternes: [],
      apportsReserves: [],
      fourchetteMots: { min: 0, max: 5000 },
    } as unknown as StructureBrief,
    faits: [],
    maintenant: new Date("2026-12-23T10:00:00Z"),
  } as EntreeRedaction;
  const appeler: AppelModele = async () => ({
    texte: JSON.stringify({ directAnswer: "Réponse.", bodyHtml, faq: [] }),
    coutUsd: 0.1,
  });
  const r = await redigerArticle(entree, appeler, new CompteurCout());
  if (r.verdict !== "redige") throw new Error(`attendu redige : ${JSON.stringify(r)}`);
  return r.problemes.filter((p) => p.probleme === "regle_de_marque");
}

const section = (corps: string) => `<h2>Un titre de section pour la page</h2><p>${corps}</p>`;

describe("ville_siege : consigne de correction envoyée au rédacteur", () => {
  it("remplace « Retirer : ville_siege » par une consigne claire", async () => {
    const [p] = await attendusDeMarque(section("Nous intervenons uniquement à Grenoble."));
    expect(p?.attendu).toBe(CONSIGNE);
  });

  it("ne change pas le libellé des autres codes", async () => {
    const [p] = await attendusDeMarque(section("Relu par un avocat via Calendly."));
    expect(p?.attendu).toBe("Retirer : calendly, avocat");
  });

  it("garde les autres codes à la suite, et la correction reste grave même avec cta_multiple", async () => {
    const [p] = await attendusDeMarque(
      section(
        'Nous intervenons uniquement à Grenoble. <a href="/contact">a</a> <a href="/contact">b</a>',
      ),
    );
    expect(p?.attendu).toBe(`${CONSIGNE}. Retirer : cta_multiple`);
    expect(peutSeReecrire({ ...p!, section: "global" })).toBe(false);
  });
});
