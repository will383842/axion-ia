/**
 * C44, relecture : l'avis « à nuancer » reste bloquant au moindre doute (familles de mots, remarque
 * du vérificateur, reprise, contexte, ligne tolérée qui ne couvre qu'elle-même). Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { CompteurCout, type AppelModele } from "./commun";
import { nuanceSansRisque, nuanceToleree } from "./nuance-sans-risque";
import { verifierFaits } from "./verificateur-faits";

const ANODINE = "Il est utile de relire le texte avant de l\'envoyer.";

async function verifier(o: {
  affirmation: string;
  corps?: string;
  faq?: ReadonlyArray<{ question: string; answer: string }>;
  remarque?: string;
}) {
  const appel: AppelModele = async () => ({
    texte: JSON.stringify({
      affirmations: [
        {
          affirmation: o.affirmation,
          section: 0,
          verdict: "a_nuancer",
          ...(o.remarque !== undefined ? { remarque: o.remarque } : {}),
        },
      ],
    }),
    coutUsd: 0.1,
    sources: [],
  });
  const r = await verifierFaits(
    {
      directAnswer: "Une réponse courte et simple.",
      bodyHtml: o.corps ?? `<h2>Ranger ses dossiers</h2><p>${o.affirmation}</p>`,
      faq: o.faq ?? [],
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

const bloque = async (o: Parameters<typeof verifier>[0]) => {
  const r = await verifier(o);
  expect(doutes(r).length).toBeGreaterThan(0);
};

describe("familles exclues", () => {
  it.each([
    "Les employeurs sont tenus d'informer leurs équipes.",
    "Il est nécessaire de déclarer chaque traitement avant de commencer.",
    "Un employeur peut licencier un salarié qui refuse cet outil.",
    "Un salarié ne peut pas refuser cet outil.",
    "Un registre est requis avant la mise en service.",
    "Vous êtes dispensé de déclaration.",
    "Le travail de nuit est prohibé dans ce métier.",
    "Le rgpd demande un registre pour chaque fichier.",
    "La région prend en charge cette formation.",
    "La formation est cofinancée par la région.",
    "Cette formation est éligible au compte formation.",
    "Un artisan du bâtiment a repris le contrôle de ses dossiers avec cette méthode.",
    "Nous accompagnons déjà des artisans de votre région.",
    "Cette méthode diminue les erreurs de saisie.",
    "Cet outil vous permettra d'éviter les oublis.",
    "Cette méthode mettra fin aux oublis.",
    "Nous reprendrons le travail sans supplément.",
    "Vous êtes satisfait ou nous reprenons tout.",
    "Un cinquième des dossiers se perd en route.",
    "Un dixième des dossiers se perd en route.",
    "Une trentaine de dossiers se perd en route.",
    "Une quarantaine de dossiers se perd en route.",
    "Toutes les entreprises de la région utilisent cet outil.",
    "L'outil chatgpt garde vos fichiers sans vous prévenir.",
    "Les outils de microsoft lisent vos courriels.",
    "La banque de france publie ce classement.",
    "L'inspection du travail contrôle ces fichiers.",
    "L’inspection du travail contrôle ces fichiers.",
    "Cette posture soulage les douleurs du dos.",
    "Une multiprise en cascade ne provoque pas d'incendie.",
  ])("bloquante : %s", async (p) => {
    expect(nuanceSansRisque(p)).toBe(false);
    await bloque({ affirmation: p });
  });

  it("la phrase anodine reste un avertissement", async () => {
    expect((await verifier({ affirmation: ANODINE })).verdict).toBe("verifie");
  });
});

describe("remarque du vérificateur : liste fermée de tournures anodines", () => {
  it.each([
    "Incorrect : la source dit l'inverse.",
    "La source dément cette phrase.",
    "Affirmation fictive.",
    "Absent du dossier de preuves.",
    "Aucune preuve dans le dossier.",
    "Rien ne confirme cette phrase.",
    "La source ne dit pas cela.",
    "Non vérifiable.",
    "Non sourcé.",
    "À nuancer : la source dément.",
    "Remarque sans tournure connue.",
  ])("bloquante : %s", async (remarque) => {
    await bloque({ affirmation: ANODINE, remarque });
  });

  it.each([
    "",
    "À nuancer.",
    "Trop général.",
    "Formulation trop affirmative.",
    "Phrase un peu trop générale, à préciser.",
    "Ajouter « souvent » ou « en général ».",
    "Ton un peu trop affirmatif.",
  ])("avertissement : « %s »", async (remarque) => {
    expect((await verifier({ affirmation: ANODINE, remarque })).verdict).toBe("verifie");
  });
});

describe("contexte de la phrase", () => {
  it("reprise « Elle … » après une phrase risquée", async () => {
    const p = "Elle couvre la formation de toute l'équipe.";
    await bloque({
      affirmation: p,
      corps: `<h2>Ranger</h2><p>La région propose une aide aux PME. ${p}</p>`,
    });
  });

  it("réponse de FAQ : la question compte", async () => {
    const q = "La formation est-elle remboursée par l'OPCO ?";
    const a = "En général, elle l'est pour toute l'équipe.";
    await bloque({ affirmation: a, corps: "<h2>Ranger</h2>", faq: [{ question: q, answer: a }] });
    await bloque({
      affirmation: ANODINE,
      corps: "<h2>Ranger</h2>",
      faq: [{ question: q, answer: ANODINE }],
    });
  });

  it("puce : le paragraphe qui précède la liste compte, même sans deux-points", async () => {
    const puce = "Un affichage clair dans chaque bureau";
    await bloque({
      affirmation: puce,
      corps: `<h2>Ranger</h2><p>Voici les obligations légales.</p><ul><li>${puce}</li></ul>`,
    });
  });

  it("intertitre : ses phrases héritent de l'exclusion, pas celles de la section suivante", async () => {
    await bloque({
      affirmation: ANODINE,
      corps: `<h2>Ce que la loi impose</h2><p>${ANODINE}</p>`,
    });
    await bloque({
      affirmation: ANODINE,
      corps: `<h2>Les aides de la région</h2><h3>Ranger</h3><p>${ANODINE}</p>`,
    });
    const r = await verifier({
      affirmation: ANODINE,
      corps: `<h2>Ce que la loi impose</h2><p>Voir le texte.</p><h2>Ranger</h2><p>${ANODINE}</p>`,
    });
    expect(r.corrections.filter((c) => c.verification?.affirmation === ANODINE)).toEqual([]);
  });

  it.each(["Cela évite les oublis au bureau.", "Ça évite les oublis au bureau."])(
    "début qui reprend : %s",
    (p) => {
      expect(
        nuanceToleree({ directAnswer: "", bodyHtml: `<p>${p}</p>`, faq: [] }, p, undefined),
      ).toBe(false);
    },
  );

  it("« il » impersonnel d'une tournure admise : ne reprend rien", () => {
    const corps = { directAnswer: "", bodyHtml: `<p>${ANODINE}</p>`, faq: [] };
    expect(nuanceToleree(corps, ANODINE)).toBe(true);
  });
});

describe("une ligne tolérée ne couvre qu'elle-même", () => {
  it.each([
    [
      "intertitre chiffré",
      `<h2>45 % des dossiers sont perdus chaque année</h2><p>${ANODINE}</p>`,
      ANODINE,
    ],
    [
      "puce chiffrée voisine",
      "<h2>Ranger</h2><ul><li>Vous pouvez commencer par une question simple.</li><li>45 % de temps en moins</li></ul>",
      "Vous pouvez commencer par une question simple.",
    ],
    ["intertitre de loi", `<h2>Ce que la loi impose</h2><p>${ANODINE}</p>`, ANODINE],
  ])("%s : bloquant", async (_nom, corps, affirmation) => {
    await bloque({ affirmation, corps });
  });
});
