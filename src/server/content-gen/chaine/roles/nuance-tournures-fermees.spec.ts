/**
 * C44 : « à nuancer » ne devient un avertissement que pour une phrase ENTIÈRE d'une liste fermée.
 * Phrases pièges et textes inventés.
 */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./commun";
import { nuanceSansRisque, nuanceToleree, TOURNURES_ADMISES } from "./nuance-sans-risque";
import { verifierFaits } from "./verificateur-faits";

/** Au moins un exemple par tournure, dans l'ordre de la liste. */
const ADMISES: ReadonlyArray<ReadonlyArray<string>> = [
  [
    "Il est utile de relire le texte avant de l'envoyer.",
    "Il est souvent utile de reformuler votre message avant de le partager.",
    "Il est parfois utile de relire son brouillon avant de le classer.",
    "Il est utile de relire le document avant de l’envoyer.",
  ],
  [
    "Il est utile de noter les idées avant de rédiger.",
    "Il est souvent utile de lister vos questions avant de commencer à écrire.",
  ],
  [
    "Pour commencer, notez vos idées dans un brouillon.",
    "Pour commencer, listez les questions dans un carnet.",
  ],
  [
    "Vous pouvez relire votre texte à voix haute.",
    "Vous pouvez aussi reformuler le message à voix haute.",
  ],
  [
    "Dans un texte, chaque idée peut avoir son paragraphe.",
    "Dans un document, chaque idée peut avoir son paragraphe.",
  ],
  [
    "Vous pouvez commencer par une question simple.",
    "Vous pouvez aussi terminer par une phrase courte.",
  ],
];

const PIEGES_RELECTURE = [
  "Cette pratique est proscrite dans les écoles.",
  "Le patron peut filmer les bureaux à volonté.",
  "Le fisc peut demander ce document.",
  "Une enveloppe publique couvre la dépense.",
  "Les ventes progressent avec cet outil.",
  "Cet outil libère du temps à chaque passage.",
  "Cet outil ne se trompe pas.",
  "Cet outil apaise l'anxiété des équipes.",
  "La majeure partie des dirigeants utilise cet outil.",
];

const PIEGES_INEDITS: Readonly<Record<string, ReadonlyArray<string>>> = {
  loi: [
    "Il est obligatoire de relire le document avant de le classer.",
    "Un bailleur peut conserver ces copies sans limite.",
    "Il est utile de relire le contrat avant de l'envoyer.",
    "Il est utile de relire le texte avant de le signer.",
  ],
  organisme: [
    "Il est utile de relire le message avant de l'envoyer au greffe.",
    "La mutuelle relit le document avant de le classer.",
    "Pour commencer, notez les questions dans un carnet de la préfecture.",
  ],
  financement: [
    "Une cagnotte couvre la relecture du message.",
    "Vous pouvez commencer par une question simple à votre banquier.",
    "Dans un document, chaque idée peut avoir son paragraphe et son mécène.",
  ],
  resultat: [
    "Il est utile de relire le texte avant de l'envoyer et vos ventes décollent.",
    "Vous pouvez relire votre texte à voix haute et repérer chaque faute.",
    "Dans un message, chaque idée peut avoir son paragraphe et trouver son lecteur.",
  ],
  promesse: [
    "Il est toujours utile de relire le texte avant de l'envoyer.",
    "Vous allez aimer relire votre message à voix haute.",
    "Pour commencer, notez vos idées dans un brouillon et tout ira bien.",
  ],
  sante: [
    "Vous pouvez relire votre texte à voix haute pour calmer l'angoisse.",
    "Il est utile de noter les idées avant de commencer à écrire pour mieux dormir.",
    "Vous pouvez relire votre texte à voix basse contre la migraine.",
  ],
  proportion: [
    "Il est très souvent utile de relire le texte avant de l'envoyer.",
    "Presque chacun gagne à relire son message.",
    "Dans un texte, chaque idée sur deux peut avoir son paragraphe.",
  ],
  date: [
    "Il est utile de relire le message avant de l'envoyer le soir de Noël.",
    "Pour commencer, notez vos idées dans un carnet dès l'aube.",
    "Il est désormais utile de relire le texte avant de l'envoyer.",
  ],
  prix: [
    "Il est utile de relire le texte avant de l'envoyer au rabais.",
    "Vous pouvez commencer par une question simple et sans débourser.",
    "Pour commencer, notez vos idées dans un carnet à petit sou.",
  ],
  comparaison: [
    "Il est plus utile de relire le texte avant de l'envoyer.",
    "Il est préférable de relire le message avant de l'envoyer.",
    "Vous pouvez commencer par une question plus courte.",
  ],
  "nom propre et variantes": [
    "Dans un document, chaque idée peut avoir son paragraphe, comme chez Durand.",
    "Il n'est pas utile de relire le texte avant de l'envoyer.",
    "Il est utile de relire le texte avant de l'envoyer !",
    "Il est utile de relire le texte avant de l'envoyer ?",
    "Il est utile de relire le Texte avant de l'envoyer.",
    "Vous pouvez terminer par une question simple, le patron décidera.",
    "Selon nous, il est utile de relire le texte avant de l'envoyer.",
  ],
};

async function verifier(phrase: string) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [{ affirmation: phrase, section: 0, verdict: "a_nuancer" }],
    }),
    coutUsd: 0.1,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: `<h2>Ranger ses dossiers</h2><p>${phrase}</p>`,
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

describe("tournures admises", () => {
  it("chaque tournure a son exemple, et chaque exemple sa tournure", () => {
    expect(ADMISES).toHaveLength(TOURNURES_ADMISES.length);
    ADMISES.forEach((exemples, i) => {
      for (const p of exemples) {
        const forme = (p.charAt(0).toLowerCase() + p.slice(1)).replace(/’/g, "'");
        expect(TOURNURES_ADMISES[i]!.test(forme), p).toBe(true);
      }
    });
  });

  it("aucune partie libre dans une forme", () => {
    for (const t of TOURNURES_ADMISES) {
      expect(t.source.startsWith("^") && t.source.endsWith("\\.$")).toBe(true);
      // Ni joker, ni classe de caractères, ni répétition ouverte.
      expect(t.source.slice(0, -3)).not.toMatch(/[.*+[\]{}\\]/);
    }
  });

  it.each(ADMISES.flat())("avertissement : %s", async (p) => {
    expect((await verifier(p)).verdict).toBe("verifie");
  });
});

/** Avis qui sont des DOUTES : phrase sensible « à nuancer » ou phrase non examinée. */
const doutes = (r: { avertissements?: ReadonlyArray<{ verification?: { motif: string } }> }) =>
  (r.avertissements ?? []).filter((a) =>
    ["a_nuancer_sensible", "non_examinee"].includes(a.verification?.motif ?? ""),
  );

describe("tout le reste est un doute", () => {
  it("au moins 25 pièges inédits, deux par famille au moins", () => {
    expect(Object.values(PIEGES_INEDITS).flat().length).toBeGreaterThanOrEqual(25);
    for (const f of Object.values(PIEGES_INEDITS)) expect(f.length).toBeGreaterThanOrEqual(2);
  });

  it.each([...PIEGES_RELECTURE, ...Object.values(PIEGES_INEDITS).flat()])(
    "bloquante : %s",
    async (p) => {
      expect(nuanceSansRisque(p)).toBe(false);
      const r = await verifier(p);
      expect(doutes(r).length).toBeGreaterThan(0);
    },
  );
});

/** La liste ferme la phrase seule : ces exclusions se voient par ce qui la gouverne. */
describe("exclusions vues par le contexte", () => {
  const PHRASE = "Il est utile de relire le texte avant de l'envoyer.";
  const toleree = (bodyHtml: string) =>
    nuanceToleree({ directAnswer: "", bodyHtml, faq: [] }, PHRASE);

  it("témoin : sans contexte risqué, la phrase passe", () => {
    expect(toleree(`<h2>Comment revoir son classement</h2><p>${PHRASE}</p>`)).toBe(true);
  });

  it.each([
    [
      "témoignage au passé composé",
      `<h2>Comment un artisan a revu son classement</h2><p>${PHRASE}</p>`,
    ],
    ["lien", `<h2>Voir <a href="/fr/guide">ce guide</a></h2><p>${PHRASE}</p>`],
    ["tableau", `<table><tr><td>Un texte</td></tr></table><ul><li>${PHRASE}</li></ul>`],
    ["entité non décodée", `<h2>Une note &frac12; prête</h2><p>${PHRASE}</p>`],
  ])("%s : bloquant", (_nom, html) => {
    expect(toleree(html)).toBe(false);
  });
});
