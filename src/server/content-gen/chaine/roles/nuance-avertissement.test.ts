/**
 * C44 : une affirmation « a_nuancer » (jugement du modèle) sur une phrase sans rien de risqué devient
 * un avertissement visible, non bloquant. Chaque exclusion, et tout doute, reste bloquant.
 * Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./commun";
import { verifierFaits } from "./verificateur-faits";
import { nuanceSansRisque } from "./nuance-sans-risque";

const ANODINE = "Il est utile de relire le texte avant de l\'envoyer.";

async function verifier(
  phrase: string,
  o: {
    affirmation?: string;
    verdict?: string;
    lignes?: ReadonlyArray<{ affirmation: string; verdict: string }>;
    corps?: string;
    remarque?: string;
  } = {},
) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: (
        o.lignes ?? [{ affirmation: o.affirmation ?? phrase, verdict: o.verdict ?? "a_nuancer" }]
      ).map((l) => ({
        ...l,
        section: 0,
        ...(o.remarque ? { remarque: o.remarque } : {}),
      })),
    }),
    coutUsd: 0.3,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: o.corps ?? `<h2>Ranger ses dossiers</h2><p>${phrase}</p>`,
      faq: [],
      faits: [],
      testerLien: async (url) => ({ statut: 200, urlFinale: url }),
    },
    appel,
    new CompteurCout(),
  );
  if (r.verdict === "illisible") throw new Error(r.raison);
  return r;
}

/** Avis qui sont des DOUTES : phrase sensible « à nuancer » ou phrase non examinée. */
const doutes = (r: { avertissements?: ReadonlyArray<{ verification?: { motif: string } }> }) =>
  (r.avertissements ?? []).filter((a) =>
    ["a_nuancer_sensible", "non_examinee"].includes(a.verification?.motif ?? ""),
  );

describe("a_nuancer anodin : avertissement, pas de blocage", () => {
  it("cite la phrase et dit qu'elle est à nuancer, sans correction", async () => {
    const r = await verifier(ANODINE);
    expect(r.verdict).toBe("verifie");
    expect(r.corrections).toEqual([]);
    expect(r.codeRefus).toBeNull();
    expect(r.avertissements).toEqual([
      expect.objectContaining({
        section: 0,
        probleme: `affirmation_a_nuancer : affirmation à nuancer « ${ANODINE} »`,
      }),
    ]);
    expect(r.avertissements?.[0]?.attendu).toContain(ANODINE);
    expect(r.tableau).toMatchObject([{ verdict: "a_nuancer", motif: "jugement_modele" }]);
  });

  it.each([
    "Pour commencer, notez vos idées dans un brouillon.",
    "Vous pouvez aussi relire votre message à voix haute.",
  ])("%s", async (p) => {
    expect((await verifier(p)).verdict).toBe("verifie");
  });
});

describe("a_nuancer : chaque exclusion reste un doute, relecture obligatoire", () => {
  const cas: ReadonlyArray<readonly [string, string]> = [
    ["chiffre", "Une méthode claire évite 3 oublis au bureau."],
    ["nombre en lettres", "Une méthode claire évite trois oublis au bureau."],
    ["pourcentage", "Une méthode claire évite la moitié des oublis au bureau."],
    ["pourcentage écrit", "Une méthode claire évite un grand pourcentage des oublis."],
    ["date", "Une méthode claire évite les oublis depuis janvier."],
    ["mois", "Une méthode claire évite les oublis en mars."],
    ["année", "Une méthode claire évite les oublis cette année."],
    ["durée", "Une méthode claire évite des heures de recherche."],
    ["prix", "Une méthode claire ne coûte presque rien au bureau."],
    ["montant", "Une méthode claire évite de perdre des euros au bureau."],
    ["obligation", "Vous devez ranger vos dossiers avec une méthode claire."],
    ["loi", "La loi demande une méthode de classement claire."],
    ["interdit", "Il est interdit de jeter un dossier sans le classer."],
    ["réglement", "Le règlement demande un classement clair des dossiers."],
    ["norme", "Une norme décrit la bonne méthode de classement."],
    ["droit", "Vos salariés ont le droit de consulter ces dossiers."],
    ["contrat signé", "Un contrat signé doit rester dans le dossier."],
    ["sanction", "Un classement confus expose à une sanction."],
    ["engage", "Ce classement engage la personne qui le tient."],
    ["organisme (sigle)", "Une méthode claire est demandée par la CNIL au bureau."],
    ["organisme en minuscules", "Une méthode claire est suivie par la préfecture du coin."],
    ["produit nommé", "Une méthode claire se prépare bien avec Excel au bureau."],
    ["entreprise nommée", "Une méthode claire est celle de Dupont Frères au bureau."],
    ["personne nommée", "Une méthode claire est celle que décrit madame Durand."],
    ["nom propre en tête", "Microsoft propose une méthode de classement claire."],
    ["lien", 'Une <a href="https://exemple.fr/x">méthode claire</a> évite les oublis.'],
    ["adresse en clair", "Une méthode claire est décrite sur exemple.fr pour vous."],
    ["financement", "Une méthode claire peut ouvrir un financement pour le bureau."],
    ["aide", "Des aides existent pour installer une méthode claire."],
    ["subvention", "Une subvention couvre souvent ce type de méthode claire."],
    ["crédit d'impôt", "Un crédit d'impôt concerne ce classement clair."],
    ["résultat client", "Nos clients retrouvent leurs dossiers sans chercher."],
    ["gain", "Une méthode claire fait gagner du chiffre au bureau."],
    ["promesse", "Vous retrouverez chaque dossier avec cette méthode claire."],
    ["garantie", "Cette méthode claire garantit un bureau sans oubli."],
    ["absolu", "Une méthode claire évite toujours les oublis au bureau."],
    ["santé", "Une méthode claire réduit le stress de l'équipe au bureau."],
    ["sécurité", "Une méthode claire protège la sécurité des dossiers du bureau."],
    ["majuscule dans la phrase", "Une méthode claire appelée Rangement évite les oublis."],
    ["premier mot inconnu (doute)", "Trello évite souvent les oublis au bureau."],
    ["entité HTML inconnue (doute)", "Une méthode claire &frac12; évite les oublis au bureau."],
  ];
  it.each(cas)("%s", async (_nom, p) => {
    const r = await verifier(p);
    expect(r.corrections).toEqual([]);
    expect(doutes(r)).toHaveLength(1);
    expect(r.avertissements).toHaveLength(1);
  });
});

describe("a_nuancer : le doute reste signalé", () => {
  it("phrase introuvable dans l'article", async () => {
    const r = await verifier(ANODINE, { affirmation: "Le classement aide beaucoup les équipes." });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it("phrase présente deux fois : pas retrouvée de façon unique", async () => {
    const r = await verifier(ANODINE, {
      corps: `<h2>Ranger</h2><p>${ANODINE}</p><p>${ANODINE}</p>`,
    });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it("citation partielle d'une phrase qui dit davantage", async () => {
    const p = "Une méthode claire évite les oublis, et vous devez la suivre.";
    const r = await verifier(p, { affirmation: "Une méthode claire évite les oublis" });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it("élément de liste introduit par une obligation", async () => {
    const r = await verifier(ANODINE, {
      corps: `<h2>Ranger</h2><p>Vous devez suivre cette règle :</p><ul><li>${ANODINE}</li></ul>`,
    });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it("cellule de tableau", async () => {
    const r = await verifier(ANODINE, {
      corps: `<h2>Ranger</h2><table><tr><td>${ANODINE}</td></tr></table>`,
    });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it("la remarque du modèle dit que la source contredit", async () => {
    const r = await verifier(ANODINE, { remarque: "La source contredit cette phrase." });
    expect(doutes(r).length).toBeGreaterThan(0);
  });

  it.each(["a_retirer"])("verdict %s : toujours bloquant", async (verdict) => {
    expect((await verifier(ANODINE, { verdict })).corrections).toHaveLength(1);
  });

  it("confirme sans source reconnue, phrase sensible : bloquant", async () => {
    const r = await verifier("Cette méthode est financée par votre OPCO.", { verdict: "confirme" });
    expect(r.corrections).toHaveLength(1);
    expect(r.tableau).toMatchObject([{ motif: "source_non_reconnue" }]);
  });

  it("confirme sans source reconnue, phrase sans risque : note, jamais retrait", async () => {
    const r = await verifier(ANODINE, { verdict: "confirme" });
    expect(r.corrections).toEqual([]);
    expect(r.tableau).toMatchObject([{ verdict: "a_nuancer", motif: "source_non_reconnue" }]);
    expect(doutes(r)).toEqual([]);
  });

  it("phrase chiffrée non examinée : doute, jamais bloquante", async () => {
    const r = await verifier(ANODINE, {
      corps: `<h2>Ranger</h2><p>${ANODINE} Le classement concerne 45 % des bureaux.</p>`,
    });
    expect(r.corrections).toEqual([]);
    expect(doutes(r)).toHaveLength(1);
    expect(r.avertissements).toHaveLength(2);
  });

  it("cas mixte : un avertissement et un vrai défaut, l'article reste bloqué", async () => {
    const faux = "Le classement papier est obligatoire pour chaque bureau.";
    const r = await verifier(ANODINE, {
      corps: `<h2>Ranger</h2><p>${ANODINE} ${faux}</p>`,
      lignes: [
        { affirmation: ANODINE, verdict: "a_nuancer" },
        { affirmation: faux, verdict: "a_retirer" },
      ],
    });
    expect(r.verdict).toBe("a_corriger");
    expect(r.corrections.map((c) => c.verification?.affirmation)).toEqual([faux]);
    expect(r.avertissements).toHaveLength(1);
  });

  it("la fonction pure ne laisse rien passer de vide", () => {
    expect(nuanceSansRisque("")).toBe(false);
  });
});
