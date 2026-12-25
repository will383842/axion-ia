/**
 * Essai C44 : faux refus du collecteur, rejoués SANS réseau avec des réponses fabriquées au format de
 * l'API Messages (blocs `server_tool_use`, `web_search_tool_result`, `web_fetch_tool_result`).
 * Première partie : le fait est bon, la comparaison était trop littérale. Seconde partie : les
 * protections, qui doivent continuer de refuser. Pages et chiffres FICTIFS.
 */
import { describe, expect, it, vi } from "vitest";
import type { ReponseMessages } from "../../clients/claude-search";
import {
  creerAppelModeleChaine,
  type DependancesAppelChaine,
} from "../branchement/appel-modele-io";
import { collecterFaits } from "./collecteur-faits";
import { CompteurCout } from "./commun";
import { dateCompleteDansPage } from "./comparaison-souple";
import { nombresAbsentsDeLExtrait } from "./nombres";
import { nombresSansEquivalent, valeurDansExtrait } from "./nombres-equivalents";

const MAINTENANT = new Date("2026-12-25T10:00:00Z");

interface Page {
  readonly url: string;
  readonly texte: string;
  /** Adresse demandée à l'outil quand elle diffère de l'adresse rendue (redirection). */
  readonly demandee?: string;
}

const PHRASE = "Une remise de fin de saison réduit la marge de 12 % en moyenne.";
const FAIT = {
  enonce: "Une remise de fin de saison réduit la marge de 12 % en moyenne.",
  valeur: "12 %",
  extrait: PHRASE,
  url: "https://etudes.example/remises",
  editeur: "Éditeur fictif",
  datePublication: "2025-09-12",
  confiance: "haute",
  texteReference: false,
};
const PAGE: Page = { url: FAIT.url, texte: `Publié le 12 septembre 2025. ${PHRASE}` };

/** Réponse de l'API : une recherche, une lecture par page, puis le JSON du rôle. */
function reponseApi(pages: ReadonlyArray<Page>, faits: ReadonlyArray<unknown>): ReponseMessages {
  const blocs: unknown[] = [
    { type: "server_tool_use", id: "s0", name: "web_search", input: { query: "remises" } },
    {
      type: "web_search_tool_result",
      tool_use_id: "s0",
      content: pages.map((p) => ({
        type: "web_search_result",
        url: p.demandee ?? p.url,
        title: "Titre",
        encrypted_content: "x",
      })),
    },
  ];
  pages.forEach((p, i) => {
    blocs.push(
      {
        type: "server_tool_use",
        id: `f${i}`,
        name: "web_fetch",
        input: { url: p.demandee ?? p.url },
      },
      {
        type: "web_fetch_tool_result",
        tool_use_id: `f${i}`,
        content: {
          type: "web_fetch_result",
          url: p.url,
          content: {
            type: "document",
            title: "Titre",
            source: { type: "text", media_type: "text/plain", data: p.texte },
          },
        },
      },
    );
  });
  blocs.push({ type: "text", text: JSON.stringify({ faits }) });
  return {
    content: blocs,
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } },
  } as unknown as ReponseMessages;
}

async function collecter(pages: ReadonlyArray<Page>, faits: ReadonlyArray<unknown>) {
  const deps = {
    reserver: vi.fn(async () => ({ model: "m", reservation: { id: "L1" } })),
    solder: vi.fn(async () => undefined),
    appeler: vi.fn(async () => reponseApi(pages, faits)),
    env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
  } as unknown as DependancesAppelChaine;
  return collecterFaits(
    { sujet: "s", questionsFactuelles: ["q"], sujetSensible: false, maintenant: MAINTENANT },
    creerAppelModeleChaine("job", "blog_article", deps),
    new CompteurCout(),
  );
}

/** Raison d'écart du fait unique, ou « retenu ». */
async function verdict(page: Partial<Page>, fait: Record<string, unknown> = {}) {
  const r = await collecter([{ ...PAGE, ...page }], [{ ...FAIT, ...fait }]);
  return r.faits.length === 1 ? "retenu" : (r.ecartes[0]?.raison ?? "aucun fait");
}

it("témoin : le fait de base est retenu", async () => {
  expect(await verdict({})).toBe("retenu");
});

describe("faux refus corrigés : adresse", () => {
  it.each([
    ["barre finale", "https://etudes.example/remises/"],
    ["www", "https://www.etudes.example/remises"],
    ["http", "http://etudes.example/remises"],
    ["fragment", "https://etudes.example/remises#marge"],
    ["paramètre de suivi", "https://etudes.example/remises?utm_source=lettre"],
  ])("%s : même page", async (_nom, url) => {
    expect(await verdict({}, { url })).toBe("retenu");
  });

  it("redirection : le fait cite l'adresse demandée, l'outil rend l'adresse finale", async () => {
    const r = await collecter(
      [{ ...PAGE, url: "https://etudes.example/2025/remises", demandee: FAIT.url }],
      [FAIT],
    );
    // Le fait gardé porte l'adresse RÉELLEMENT lue.
    expect(r.faits.map((f) => f.url)).toEqual(["https://etudes.example/2025/remises"]);
  });
});

describe("faux refus corrigés : extrait coupé par la mise en forme", () => {
  it.each([
    [
      "gras et lien markdown",
      "Une [remise de fin de saison](/r) réduit la marge de **12 %** en moyenne.",
    ],
    [
      "balises HTML",
      "Une remise de fin de saison réduit la <strong>marge</strong> de 12&nbsp;% en moyenne.",
    ],
    [
      "trait d'union conditionnel",
      "Une remise de fin de sai\u00adson réduit la marge de 12 % en moyenne.",
    ],
    ["espace devant le signe", "Une remise de fin de saison réduit la marge de 12% en moyenne."],
  ])("%s", async (_nom, phrase) => {
    expect(await verdict({ texte: `Publié le 12 septembre 2025. ${phrase}` })).toBe("retenu");
  });

  it("points de suspension après une phrase copiée en entier", async () => {
    expect(await verdict({}, { extrait: `${PHRASE.slice(0, -1)}…` })).toBe("retenu");
    expect(await verdict({}, { extrait: `… ${PHRASE} […]` })).toBe("retenu");
  });
});

describe("faux refus corrigés : date de publication écrite autrement", () => {
  it.each([
    "12/09/2025",
    "12.09.2025",
    "2025-09-12",
    "12 sept. 2025",
    "September 12, 2025",
    "Sep 12, 2025",
  ])("%s", async (date) => {
    expect(await verdict({ texte: `${date} | Équipe. ${PHRASE}` })).toBe("retenu");
  });
});

describe("faux refus corrigés : nombre écrit autrement", () => {
  const avecPhrase = (phrase: string, fait: Record<string, unknown>) =>
    verdict({ texte: `Publié le 12 septembre 2025. ${phrase}` }, { extrait: phrase, ...fait });

  it("nombre en lettres, sans autre mot qui le qualifie", async () => {
    expect(
      await avecPhrase("Le délai de paiement est fixé à soixante jours.", {
        enonce: "Le délai de paiement est de 60 jours.",
        valeur: "60 jours",
      }),
    ).toBe("retenu");
  });

  it.each([
    [
      "Le délai de paiement est de soixante jours.",
      "Le délai de paiement est de 60 jours.",
      "60 jours",
    ],
    [
      "Le budget du service s'élève à 1 200 euros.",
      "Le budget du service est de 1 200 €.",
      "1200 €",
    ],
    [
      "Le secteur du bâtiment représente 12 pour cent des ventes.",
      "Le secteur du bâtiment représente 12 % des ventes.",
      "12 % des ventes",
    ],
    [
      "Le coût du projet est de 1,5 million d'euros.",
      "Le coût du projet est de 1 500 000 €.",
      "1 500 000 €",
    ],
    [
      "L'enquête porte sur deux mille entreprises.",
      "L'enquête porte sur 2000 entreprises.",
      "2 000 entreprises",
    ],
  ])("phrase simple : %s", async (phrase, enonce, valeur) => {
    expect(await avecPhrase(phrase, { enonce, valeur })).toBe("retenu");
  });

  it("nombre écrit pareil : la tournure ne compte pas, comme avant", async () => {
    for (const [phrase, valeur] of [
      ["Il faut au moins 60 jours pour conclure.", "60 jours"],
      ["La marge évolue de -12 % en moyenne.", "-12 %"],
      ["Le délai est ramené de 60 jours à 30 jours.", "30 jours"],
      ["La durée est de un à trois ans selon la branche.", "trois ans"],
    ] as const)
      expect(await avecPhrase(phrase, { enonce: "Une mesure est donnée.", valeur }), phrase).toBe(
        "retenu",
      );
  });

  it("une quantité n'est pas une année : « 2 000 entreprises », « 2000 euros »", async () => {
    expect(
      await avecPhrase("L'enquête porte sur 2 000 entreprises de tous secteurs.", {
        enonce: "L'enquête porte sur 2 000 entreprises.",
        valeur: "2 000 entreprises",
      }),
    ).toBe("retenu");
    expect(
      await avecPhrase("Le budget moyen est de 2000 euros par campagne.", {
        enonce: "Le budget moyen est de 2000 euros.",
        valeur: "2000 euros",
      }),
    ).toBe("retenu");
  });
});

describe("faux refus corrigés : texte de référence", () => {
  it("case cochée à tort sur une page récente et datée : jugée comme une source ordinaire", async () => {
    const r = await collecter([PAGE], [{ ...FAIT, texteReference: true }]);
    expect(r.faits.map((f) => f.texteReference)).toEqual([false]);
  });

  it("service-public.gouv.fr est la nouvelle adresse de service-public.fr", async () => {
    const url = "https://entreprendre.service-public.gouv.fr/vosdroits/F1";
    expect(
      await verdict(
        { url, texte: PHRASE },
        { url, texteReference: true, datePublication: "2020-01-01" },
      ),
    ).toBe("retenu");
  });
});

describe("protections gardées", () => {
  it.each([
    ["autre page du même site", { url: "https://etudes.example/autre" }, "url_non_lue"],
    ["paramètre qui change la page", { url: `${FAIT.url}?page=2` }, "url_non_lue"],
    [
      "extrait inventé",
      { extrait: "Une remise de fin de saison double la marge." },
      "extrait_introuvable",
    ],
    [
      "autre chiffre dans l'extrait",
      { extrait: PHRASE.replace("12", "21") },
      "extrait_introuvable",
    ],
    ["chiffre coupé", { extrait: "2 % en moyenne**.**" }, "extrait_introuvable"],
    [
      "deux morceaux recollés",
      { extrait: "Une remise de fin … 12 % en moyenne." },
      "extrait_introuvable",
    ],
    ["autre valeur", { valeur: "15 %" }, "valeur_absente_de_l_extrait"],
    ["autre unité", { valeur: "12 €" }, "valeur_absente_de_l_extrait"],
    ["énoncé qui change le chiffre", { enonce: "La marge baisse de 20 %." }, "enonce_hors_extrait"],
    [
      "plus de 36 mois, sujet intemporel",
      { datePublication: "2021-09-12" },
      "source_trop_ancienne",
    ],
    [
      "vieille page hors liste cochée texte de référence",
      { datePublication: "2021-09-12", texteReference: true },
      "reference_non_admise",
    ],
    ["date future", { datePublication: "2027-01-01" }, "date_future"],
    ["année seule", { datePublication: "2025" }, "date_invalide"],
  ])("%s", async (_nom, fait, raison) => {
    expect(await verdict({}, fait)).toBe(raison);
  });

  it("année de publication absente du texte rendu : toujours refusé (date invérifiable)", async () => {
    expect(await verdict({ texte: PHRASE })).toBe("annee_absente_de_la_page");
    expect(await verdict({ texte: `© 2025 Éditeur. ${PHRASE}` })).toBe("annee_absente_de_la_page");
    // Une autre date complète n'est pas la date annoncée.
    expect(await verdict({ texte: `10/09/2025. ${PHRASE}` })).toBe("annee_absente_de_la_page");
  });

  it("fin de page coupée par la limite de lecture : extrait absent du texte lu, refusé", async () => {
    expect(await verdict({ texte: PAGE.texte.slice(0, 60) })).toBe("extrait_introuvable");
  });

  it("nombre en lettres différent, moitié ou intervalle : refusé", async () => {
    const cas = (phrase: string, valeur: string) =>
      verdict(
        { texte: `Publié le 12 septembre 2025. ${phrase}` },
        { extrait: phrase, enonce: "Le délai est fixé.", valeur },
      );
    for (const [phrase, valeur] of [
      ["Le délai ne peut dépasser quarante-cinq jours.", "60 jours"],
      ["Le délai ne peut dépasser soixante mois au total.", "60 jours"],
      ["La réunion dure deux heures et demie au total.", "2 heures"],
      ["Le délai est compris entre dix et vingt jours.", "30 jours"],
      ["Le délai convenu est de soixante jours.", "plus de 60 jours"],
    ] as const)
      expect(await cas(phrase, valeur), phrase).toBe("valeur_absente_de_l_extrait");
  });

  it("une année ancienne dans l'extrait reste refusée", async () => {
    const phrase = "En 2019, les entreprises accordaient 12 % de remise.";
    expect(
      await verdict({ texte: `Publié le 12 septembre 2025. ${phrase}` }, { extrait: phrase }),
    ).toBe("source_trop_ancienne");
  });

  it("deux adresses redirigées vers le même hôte ne font qu'UNE source", async () => {
    const pages = ["a", "b", "c"].map((h) => ({
      url: `https://etudes.example/${h}`,
      demandee: `https://${h}.example/x`,
      texte: PAGE.texte,
    }));
    const r = await collecter(
      pages,
      pages.map((p, i) => ({ ...FAIT, url: p.demandee, editeur: `E${i}` })),
    );
    expect(r.faits).toHaveLength(3);
    expect(r.verdict).toBe("dossier_insuffisant");
    expect(r.raison).toContain("1 source(s) distincte(s)");
  });
});

/** Phrase seule sur une page datée. */
const juger = (phrase: string, fait: Record<string, unknown>) =>
  verdict(
    { texte: `Publié le 12 septembre 2025. ${phrase}` },
    // L'énoncé reprend la phrase : seule la valeur est jugée.
    { extrait: phrase, enonce: phrase, valeur: null, ...fait },
  );

describe("relecture 1 : une valeur au sens différent de l'extrait est refusée", () => {
  it.each([
    // Les six cas de la relecture.
    ["-12 %", "La marge progresse de 12 pour cent en moyenne."],
    ["+12 %", "La marge évolue de -12 pour cent en moyenne."],
    ["< 60 %", "Au moins 60 pour cent des sociétés sont concernées."],
    ["> 60 jours", "Le délai est de soixante jours au plus ici."],
    ["moins de 60 jours", "Plus de soixante jours, et rarement moins de trente."],
    ["1200 € par mois", "1 200 euros par an et par salarié, payé chaque mois."],
    // Autres contournements : qualificatif présent dans l'extrait, tu par la valeur.
    ["12 %", "La marge évolue de -12 pour cent en moyenne."],
    ["12 %", "La marge évolue de \u2212 12 pour cent en moyenne."],
    ["12 %", "La marge évolue de &minus;12 pour cent en moyenne."],
    ["60 jours", "Le délai est de soixante jours, au maximum."],
    ["60 jours", "Jusqu'à soixante jours sont accordés aux clients."],
    ["60 jours", "Le délai n'est pas de soixante jours pour tous."],
    ["60 jours", "Le délai ne peut dépasser soixante jours."],
    ["60 jours", "Environ soixante jours passent avant le paiement."],
    ["60 jours", "Il faut payer sous un délai de soixante jours."],
    ["60 jours", "Le paiement intervient de trente à soixante jours après."],
    ["60 jours", "Le paiement intervient à soixante jours ou quatre-vingt-dix jours."],
    ["60 jours", "Le délai est de soixante jours ouvrés après la vente."],
    ["1200 €", "Le coût est de 1 200 euros par salarié dans le secteur."],
    ["1200 €", "Le coût est de 1 200 euros / mois dans le secteur."],
    ["1200 €", "Le coût mensuel est de 1 200 euros dans le secteur."],
    ["1200 €", "Le coût est de 1 200 euros hors taxes ce jour."],
    ["12 %", "Presque 12 pour cent des sociétés sont concernées."],
    ["12 %", "Less than 12% of companies are concerned here."],
    ["12 %", "Près de **12**% des sociétés sont concernées."],
    ["60 jours", "Le délai est de soixante jours fin de mois."],
    ["60 jours", "Le délai est de soixante jours maxi."],
    ["12 %", "La marge est de trois virgule douze pour cent."],
    ["200 €", "Le coût est d'un million deux cents euros ce jour."],
    ["200 €", "Le coût est de 1'200 euros dans le secteur."],
    ["60 jours", "Le délai est-il de soixante jours ? La loi le dit."],
    ["12 %", "La marge se situe entre 10 et 12 pour cent des ventes."],
    // Mots de la valeur présents, mais ailleurs ou dans un autre ordre.
    ["12 % des PME", "Les PME citent 12 pour cent des produits."],
    ["remise de 12 %", "Le taux de 12 pour cent concerne la remise."],
    ["≈ 12 %", "La marge progresse de 12 pour cent en moyenne."],
    ["12 % par an", "La marge progresse de 12 pour cent en moyenne."],
  ])("%s / %s", async (valeur, phrase) => {
    expect(await juger(phrase, { valeur })).toBe("valeur_absente_de_l_extrait");
  });

  it.each([
    ["La marge progresse de 12 pour cent.", "La marge baisse de 12 %."],
    ["La marge progresse de 12 pour cent.", "La marge évolue de -12 %."],
    ["Le délai est de soixante jours au plus.", "Le délai est de plus de 60 jours."],
    ["Le coût est de 1 200 euros par an.", "Le coût est de 1 200 euros par mois, soit 1,2 k€."],
  ])("énoncé : %s / %s", async (phrase, enonce) => {
    expect(await juger(phrase, { enonce })).toBe("enonce_hors_extrait");
  });
});

describe("relecture 2 : dans le doute, une année reste une année", () => {
  it.each([
    "Enquête 2019 entreprises : la moitié des sociétés utilisent un outil.",
    "Selon le baromètre 2018 PME, la moitié des sociétés utilisent un outil.",
    "Au mois de mars 2017 entreprises et commerces ont été sondés.",
    "Selon la loi de 2016 points clés, les sociétés sont concernées.",
    "Rapport 2017 % des ventes selon la catégorie de produits.",
    "Rapport 2017 pour cent des ventes selon la catégorie.",
    "Le bilan de 2017 % des ventes par catégorie de produits.",
    "Rapport 2017 euros dépensés par les sociétés.",
    "Selon la loi n° 2016 euros et centimes, les sociétés paient.",
    "En 2017 euros constants, le budget des sociétés baisse.",
    "Budget 2017 € consommé par les sociétés du secteur.",
    "Au 31 décembre 2017 € et dollars circulaient ensemble.",
    "Ce vin (millésime 2 019) se vend bien chez les cavistes.",
    "Selon le millésime 2 019 entreprises et salons ont suivi.",
    "Le rapport de 2 019 décrit les ventes par catégorie.",
  ])("%s", async (phrase) => {
    expect(await juger(phrase, {})).toBe("source_trop_ancienne");
  });

  it.each([
    "Le budget moyen est de 2000 euros selon les sociétés.",
    "Chaque société dépense 2000 € pour ce projet.",
    "L'enquête porte sur 2 019 entreprises de tous secteurs.",
    "Budget moyen des sociétés : 2 000 € par campagne.",
  ])("vraie quantité : %s", async (phrase) => {
    expect(await juger(phrase, {})).toBe("retenu");
  });
});

describe("relecture 4 : texte barré et cellules de tableau", () => {
  it.each(["del", "s", "strike", "DEL class='x'"])("<%s> : contenu retiré", async (balise) => {
    const fin = balise.split(" ")[0];
    const page = `Publié le 12 septembre 2025. Le délai maximal est de <${balise}>60 jours</${fin}> 30 jours.`;
    const f = { enonce: "Le délai est donné.", valeur: "60 jours" };
    for (const extrait of [
      "Le délai maximal est de 60 jours 30 jours.",
      "Le délai maximal est de 60 jours",
      `Le délai maximal est de <${balise}>60 jours</${fin}> 30 jours.`,
    ])
      expect(await verdict({ texte: page }, { ...f, extrait }), extrait).toBe(
        "extrait_introuvable",
      );
    expect(
      await verdict(
        { texte: page },
        { ...f, extrait: "Le délai maximal est de 30 jours.", valeur: "30 jours" },
      ),
    ).toBe("retenu");
  });

  it("texte barré en markdown, imbriqué ou jamais refermé", async () => {
    for (const barre of [
      "~~60 jours~~ 30 jours",
      "<del>60 <del>gros</del> jours</del> 30 jours",
      "<del>60 jours",
    ])
      expect(
        await verdict(
          { texte: `Publié le 12 septembre 2025. Le délai maximal est de ${barre}.` },
          { enonce: "Le délai est donné.", valeur: null, extrait: "Le délai maximal est de 60" },
        ),
        barre,
      ).toBe("extrait_introuvable");
  });

  it.each([
    [
      "cellules markdown",
      "Taux de marge moyen des commerces | 12 % | 45 %",
      "Taux de marge moyen des commerces 12 %",
    ],
    [
      "cellules recopiées avec leur trait",
      "| Taux de marge moyen des commerces | 12 % | 45 % |",
      "Taux de marge moyen des commerces | 12 %",
    ],
    [
      "deux lignes",
      "| Hiver, soldes | 12 % |\n| Été, soldes | 30 % |",
      "Hiver, soldes 12 % Été, soldes 30 %",
    ],
    [
      "lignes sans trait au bord",
      "Hiver | remise de 12 %\nÉté, soldes | 30 %",
      "remise de 12 % Été, soldes",
    ],
    [
      "tableau HTML",
      "<table><tr><td>Taux de marge des commerces</td><td>12 %</td></tr></table>",
      "Taux de marge des commerces 12 %",
    ],
    ["tabulations", "Taux de marge des commerces\t12 %\t45 %", "Taux de marge des commerces 12 %"],
  ])("%s : un extrait ne traverse pas", async (_nom, tableau, extrait) => {
    expect(
      await verdict(
        { texte: `Publié le 12 septembre 2025.\n\n${tableau}` },
        { enonce: "Un taux est donné.", valeur: null, extrait },
      ),
    ).toBe("extrait_introuvable");
  });

  it("une phrase entière dans UNE cellule reste lisible", async () => {
    expect(await verdict({ texte: `Publié le 12 septembre 2025.\n\n| Note | ${PHRASE} |` })).toBe(
      "retenu",
    );
  });
});

describe("relecture 8 : dates impossibles et dates de validité", () => {
  it.each(["2025-02-31", "2025-13-01", "2025-04-31", "2025-02-29"])("%s", async (d) => {
    const [a, m, j] = d.split("-");
    expect(
      await verdict({ texte: `Publié le ${j}/${m}/${a}. ${PHRASE}` }, { datePublication: d }),
    ).toBe("date_invalide");
  });

  it.each([
    "Offre valable jusqu'au 12/09/2025.",
    "Offre valable jusqu'au 12 septembre 2025.",
    "Inscriptions avant le 12/09/2025.",
    "12/09/2025 : date limite des inscriptions.",
    "Offre valable jusqu'au\n12/09/2025",
    "Publié par la rédaction, offre valable jusqu'au 12/09/2025.",
    "Le salon ouvre ses portes à Lyon 12/09/2025.",
  ])("%s", async (texte) => {
    expect(await verdict({ texte: `${texte}\n${PHRASE}` })).toBe("annee_absente_de_la_page");
  });

  it.each([
    "Publié le 12/09/2025. Offre valable jusqu'au 30/11/2025.",
    "Mis à jour : 12/09/2025",
    "Accueil\n12/09/2025\nOffres",
    "Par la rédaction, le 12/09/2025",
    "Publié le 12 septembre 2025, offre valable jusqu'au 30 novembre 2025.",
  ])("vraie date de publication : %s", async (texte) => {
    expect(await verdict({ texte: `${texte}\n${PHRASE}` })).toBe("retenu");
  });
});

describe("relecture 9 : points de suspension qui cachent la suite", () => {
  it.each([
    ["La remise réduit la marge...", "La remise réduit la marge seulement si elle dure."],
    ["La remise réduit la marge […]", "La remise réduit la marge, sauf en fin de saison."],
    ["… 60 pour cent des sociétés paient.", "Moins de 60 pour cent des sociétés paient."],
  ])("%s", async (extrait, phrase) => {
    expect(
      await verdict(
        { texte: `Publié le 12 septembre 2025. ${phrase}` },
        { enonce: "La remise compte.", valeur: null, extrait },
      ),
    ).toBe("extrait_introuvable");
  });
});

it("relecture 6 : adresse trouvée par la recherche mais jamais ouverte, motif distinct", async () => {
  const { url } = FAIT;
  const r = await collecterFaits(
    { sujet: "s", questionsFactuelles: ["q"], sujetSensible: false, maintenant: MAINTENANT },
    async () => ({
      texte: JSON.stringify({ faits: [FAIT, { ...FAIT, url: "https://vide.example/p" }] }),
      coutUsd: 0.1,
      sources: [
        { url, titre: "" },
        { url: "https://vide.example/p", titre: "", texte: "" },
      ],
    }),
    new CompteurCout(),
  );
  expect(r.ecartes.map((e) => e.raison)).toEqual(["page_non_ouverte", "page_sans_texte"]);
});

it("relecture 11 : service-public.fr et service-public.gouv.fr ne font qu'une source", async () => {
  const pages = [
    "https://www.service-public.fr/a",
    "https://www.service-public.gouv.fr/a",
    "https://entreprendre.service-public.gouv.fr/b",
    FAIT.url,
  ].map((url) => ({ url, texte: PAGE.texte }));
  const r = await collecter(
    pages,
    pages.map((p) => ({ ...FAIT, url: p.url })),
  );
  expect(r.faits).toHaveLength(4);
  expect(r.raison).toContain("2 source(s) distincte(s)");
});

// ── Seconde relecture : une règle générale, plus de liste de tournures ──────────────────────────

/** Énoncé qui reprend la phrase en changeant l'écriture du nombre : le nombre de l'énoncé est jugé. */
const jugerEnonce = (phrase: string, enonce: string) => juger(phrase, { enonce });

describe("fourchettes avec « un » et durées composées", () => {
  it.each([
    ["3 ans", "La durée du contrat est de un à trois ans selon la branche."],
    ["2 mois", "Le délai de traitement est d'un à deux mois en pratique."],
    ["2 ans", "La formation dure un ou deux ans selon le diplôme visé."],
    ["6 mois", "La durée du contrat est de six mois à un an dans ce cadre."],
    ["2 M€", "Le projet coûte d'un à deux millions d'euros au total."],
    ["2 ans", "La durée de l'accord est de deux ans et six mois."],
    ["2 mois", "Le préavis est de deux mois et quinze jours ici."],
    ["3 heures", "Le module dure trois heures trente en salle de cours."],
    ["3 heures", "Le module dure trois heures trente."],
    ["2 ans", "Le contrat dure deux ans, six mois en cas de rupture."],
    ["3 ans", "Le contrat dure une à trois années."],
  ])("%s / %s", async (valeur, phrase) => {
    expect(await juger(phrase, { valeur })).toBe("valeur_absente_de_l_extrait");
    expect(
      await jugerEnonce(phrase, `La durée est de ${valeur.replace("M€", "millions d'euros")}.`),
    ).toBe("enonce_hors_extrait");
  });
});

describe("évolution, approximation, négation, hypothèse, période : refusées", () => {
  it.each([
    ["30 jours", "Le délai de soixante jours est ramené à trente jours."],
    ["60 jours", "Le délai de soixante jours est ramené à trente jours."],
    ["60 jours", "Le délai, auparavant de soixante jours, est désormais de trente jours."],
    ["60 jours", "Le délai était de soixante jours, il est aujourd'hui de trente."],
    ["60 jours", "Le délai était de soixante jours."],
    ["60 jours", "L'ancien délai est de soixante jours."],
    ["12 %", "Le taux est de quelque 12 pour cent."],
    ["12 %", "Le taux est au mieux de 12 pour cent."],
    ["12 %", "Le taux est, au bas mot, de 12 pour cent."],
    ["12 %", "Le taux franchit la barre des 12 pour cent."],
    ["12 %", "Il est inexact que le taux est de 12 pour cent."],
    ["12 %", "Contrairement à l'idée reçue de 12 pour cent, le taux est faible."],
    ["12 %", "Le taux aurait été de 12 pour cent."],
    ["12 %", "L'objectif fixé est de 12 pour cent."],
    ["1200 €", "Le loyer s'élève tous les mois à 1200 euros."],
    ["1200 €", "Le loyer s'élève au trimestre à 1200 euros."],
    ["12 %", "La marge recule de 12 pour cent."],
    ["12 %", "Vrai ou faux ? Le taux est de 12 pour cent."],
    ["12 %", "Le taux est de 12 pour cent ?"],
    ["60 jours", "Le délai est de soixante jours francs."],
    ["60 jours", "Le délai est de soixante jours"],
    ["12 %", "Le taux est de 12 pour cent des ventes."],
  ])("%s / %s", async (valeur, phrase) => {
    expect(await juger(phrase, { valeur })).toBe("valeur_absente_de_l_extrait");
  });

  it("l'énoncé doit dire la même phrase : « coût moyen » n'est pas « coût médian »", async () => {
    const phrase = "Le coût médian est de 1 200 euros.";
    expect(await jugerEnonce(phrase, "Le coût moyen est de 1 200 €.")).toBe("enonce_hors_extrait");
    expect(await jugerEnonce(phrase, "Le coût est de 1 200 €.")).toBe("enonce_hors_extrait");
    // Le sujet tu par l'énoncé, ou remplacé, fait aussi refuser la valeur.
    const p = "Le coût du stage est de 1 200 euros.";
    expect(await juger(p, { valeur: "1200 €", enonce: "Le coût du permis est connu." })).toBe(
      "valeur_absente_de_l_extrait",
    );
    expect(await jugerEnonce(p, "Le coût du permis est de 1 200 €.")).toBe("enonce_hors_extrait");
  });

  it.each([
    ["Il est inexact que le délai est de soixante jours.", "le délai est de soixante jours."],
    ["On lit parfois :\nLe délai est de soixante jours.", "Le délai est de soixante jours."],
    ["Le délai est de soixante jours et six mois.", "Le délai est de soixante jours"],
  ])("extrait coupé qui cache le reste de la phrase : %s", async (page, extrait) => {
    const f = { extrait, enonce: extrait, valeur: "60 jours" };
    expect(await verdict({ texte: `Publié le 12 septembre 2025.\n${page}` }, f)).toBe(
      "valeur_absente_de_l_extrait",
    );
  });
});

it("tirage aléatoire : aucune équivalence admise dans une phrase à plusieurs nombres", () => {
  let graine = 44;
  const alea = (n: number) => {
    graine = (Math.imul(graine, 1103515245) + 12345) >>> 0;
    return (graine >>> 8) % n;
  };
  const parmi = <T>(l: ReadonlyArray<T>): T => l[alea(l.length)]!;
  const NOMBRES = [
    ["deux", "2"],
    ["trois", "3"],
    ["six", "6"],
    ["douze", "12"],
    ["trente", "30"],
    ["soixante", "60"],
    ["quatre-vingt-dix", "90"],
    ["deux cents", "200"],
  ] as const;
  const UNITES = [
    "jours",
    "mois",
    "ans",
    "heures",
    "salariés",
    "pour cent",
    "euros",
    "entreprises",
  ];
  const SUJETS = ["Le délai", "La durée du contrat", "L'effectif", "Le taux", "Le coût du stage"];
  const VERBES = ["est de", "est fixé à", "atteint", "s'élève à", "dure", "représente", "coûte"];
  const LIENS = [
    " à ",
    " ou ",
    " et ",
    ", ",
    " puis ",
    " contre ",
    " après ",
    " de ",
    " sur ",
    " ",
    " des ",
  ];
  let [admis, simples, enonces] = [0, 0, 0];
  for (let i = 0; i < 30000; i++) {
    const [lettres, chiffres] = parmi(NOMBRES);
    const [unite, sujet, verbe] = [parmi(UNITES), parmi(SUJETS), parmi(VERBES)];
    const autre = parmi([
      ...NOMBRES.map(([l]) => l),
      "un",
      "une",
      "10",
      "1 500",
      "2019",
      "une dizaine",
      "la moitié",
    ]);
    const second = `${autre}${parmi(["", ` ${unite}`, ` ${parmi(UNITES)}`])}`;
    const cible = `${lettres} ${unite}`;
    const lien = parmi(LIENS);
    const phrase = parmi([
      `${sujet} ${verbe} ${second}${lien}${cible}.`,
      `${sujet} ${verbe} ${cible}${lien}${second}.`,
      `${sujet} de ${second} ${verbe} ${cible}.`,
      `Pour ${second}, ${sujet.toLowerCase()} ${verbe} ${cible}.`,
    ]);
    const autrement = phrase.replace(cible, `${chiffres} ${unite === "pour cent" ? "%" : unite}`);
    const valeur = `${chiffres} ${unite === "pour cent" ? "%" : unite}`;
    if (valeurDansExtrait(valeur, phrase, phrase, phrase)) admis += 1;
    // Un petit nombre sans unité statistique (« 3 euros ») n'est pas contrôlé, ici comme sur main.
    if (nombresAbsentsDeLExtrait(autrement, phrase, new Set([2019])).length === 0) continue;
    enonces += 1;
    if (nombresSansEquivalent(autrement, [phrase], new Set([2019]), [phrase]).length === 0)
      admis += 1;
    // Témoin : la même phrase sans second nombre est admise, donc le tirage mesure bien quelque chose.
    const seule = `${sujet} ${verbe} ${cible}.`;
    if (valeurDansExtrait(valeur, seule, seule, seule)) simples += 1;
  }
  expect(simples).toBeGreaterThan(20000);
  expect(enonces).toBeGreaterThan(20000);
  expect(admis).toBe(0);
});

describe("texte barré par un style en ligne", () => {
  it.each([
    '<span style="text-decoration:line-through">60 jours</span> 30 jours',
    "<span class='a' style='color:red; text-decoration: line-through'>60 <span>gros</span> jours</span> 30 jours",
    '<FONT STYLE="TEXT-DECORATION-LINE:LINE-THROUGH">60 jours</FONT> 30 jours',
    '<span style="text-decoration:line-through">60 jours',
  ])("%s", async (barre) => {
    const texte = `Publié le 12 septembre 2025. Le délai maximal est de ${barre}.`;
    const f = { enonce: "Le délai est donné.", valeur: null };
    expect(await verdict({ texte }, { ...f, extrait: "Le délai maximal est de 60" })).toBe(
      "extrait_introuvable",
    );
    if (barre.endsWith("30 jours"))
      expect(await verdict({ texte }, { ...f, extrait: "Le délai maximal est de 30 jours." })).toBe(
        "retenu",
      );
  });

  it("un autre style ne retire rien", async () => {
    const texte = `Publié le 12 septembre 2025. <span style="color:red">${PHRASE}</span>`;
    expect(await verdict({ texte })).toBe("retenu");
  });
});

describe("refus trop stricts assouplis sans laisser passer un chiffre faux", () => {
  const ligne = (tableau: string, extrait: string, valeur: string) =>
    verdict(
      { texte: `Publié le 12 septembre 2025.\n\n${tableau}` },
      { extrait, valeur, enonce: "Un taux est donné." },
    );

  it("ligne entière de tableau citée avec ses barres, un seul nombre", async () => {
    const t =
      "| Secteur | Part |\n| --- | --- |\n| Commerce de détail | 28 % |\n| Bâtiment | 30 % |";
    expect(await ligne(t, "| Commerce de détail | 28 % |", "28 %")).toBe("retenu");
    expect(await ligne(t, "Commerce de détail | 28 %", "28 %")).toBe("retenu");
  });

  it.each([
    ["autre chiffre", "| Commerce de détail | 28 % |", "| Commerce de détail | 30 % |", "30 %"],
    [
      "deux colonnes de nombres",
      "| Commerce de détail | 28 % | 45 % |",
      "| Commerce de détail | 28 % | 45 % |",
      "45 %",
    ],
    [
      "colonne tue",
      "| Commerce de détail | prévision | 28 % |",
      "| Commerce de détail | 28 % |",
      "28 %",
    ],
    [
      "deux lignes",
      "| Commerce de détail | \n| Bâtiment | 30 % |",
      "| Commerce de détail | | Bâtiment | 30 % |",
      "30 %",
    ],
    [
      "cellule barrée",
      "| Commerce de détail | <s>28 %</s> |",
      "| Commerce de détail | 28 % |",
      "28 %",
    ],
  ])("refusé : %s", async (_nom, tableau, extrait, valeur) => {
    expect(await ligne(tableau, extrait, valeur)).toBe("extrait_introuvable");
  });

  it("tabulation au milieu d'une phrase, jamais entre deux cellules", async () => {
    const p = PHRASE.replace("fin de saison", "fin\tde saison");
    expect(await verdict({ texte: `Publié le 12 septembre 2025.\n${p}` })).toBe("retenu");
    for (const [tableau, extrait] of [
      ["Taux des commerces en hiver\t12 %.", "Taux des commerces en hiver 12 %."],
      ["remise en hiver\ten été\tremise de 12 %.", "en été remise de 12 %."],
      ["Taux de marge en hiver\tremise de 12 %", "Taux de marge en hiver remise de 12 %"],
    ] as const)
      expect(await ligne(tableau, extrait, "12 %"), tableau).toBe("extrait_introuvable");
  });

  it("« validé le » date un document, « valide le » une offre", async () => {
    const page = (t: string) => verdict({ texte: `${t}\n${PHRASE}` });
    expect(await page("Recommandation validée par le collège le 12 septembre 2025")).toBe("retenu");
    for (const t of [
      "Billet valide le 12 septembre 2025",
      "Validité : le 12 septembre 2025",
      "Offre validée, à saisir avant le 12 septembre 2025",
    ])
      expect(await page(t), t).toBe("annee_absente_de_la_page");
  });

  it("mot de menu : refus gardé, rien ne le distingue du titre d'un événement", async () => {
    for (const t of [
      "Consultez notre offre de services\nLe 12 septembre 2025",
      "Accueil > Inscription > Lyon, le 12 septembre 2025",
      "Offre de rentrée\nLe 12 septembre 2025",
    ])
      expect(await verdict({ texte: `${t}\n${PHRASE}` }), t).toBe("annee_absente_de_la_page");
  });
});

describe("date complète : zone relue bornée", () => {
  it("16 000 dates sur une seule ligne : jugées vite", () => {
    const page = "salon du 12/09/2025 à Lyon ".repeat(16000);
    const debut = performance.now();
    expect(dateCompleteDansPage("2025-09-12", page)).toBe(false);
    expect(performance.now() - debut).toBeLessThan(5000);
  });

  it("le contexte coupé par la borne fait refuser, jamais accepter", () => {
    const long = "mot ".repeat(200);
    expect(dateCompleteDansPage("2025-09-12", `Offre ${long}12/09/2025`)).toBe(false);
    expect(dateCompleteDansPage("2025-09-12", `12/09/2025 ${long}date limite`)).toBe(false);
    expect(dateCompleteDansPage("2025-09-12", `${long}. Publié le 12/09/2025 ${long}`)).toBe(true);
  });
});
