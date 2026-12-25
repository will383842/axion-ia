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

  it("extrait terminé par des points de suspension : la partie copiée est exacte", async () => {
    expect(
      await verdict({}, { extrait: "Une remise de fin de saison réduit la marge de 12 %…" }),
    ).toBe("retenu");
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

  it("l'exemple donné au modèle dans sa propre consigne (60 jours / soixante jours)", async () => {
    expect(
      await avecPhrase("Le délai convenu entre les parties ne peut dépasser soixante jours.", {
        enonce: "Le délai maximal de paiement est de 60 jours.",
        valeur: "60 jours",
      }),
    ).toBe("retenu");
  });

  it.each([
    ["Le panier moyen baisse de 12 pour cent en août.", "Le panier baisse de 12 %.", "12 %"],
    ["Le panier moyen atteint 1 200 euros en juin.", "Le panier atteint 1 200 €.", "1 200 €"],
    ["Le secteur pèse 1,5 million d'euros par an.", "Le secteur pèse 1 500 000 €.", "1 500 000 €"],
    ["La marge recule de 3.5 % en basse saison.", "La marge recule de 3,5 %.", "3,5 %"],
  ])("%s", async (phrase, enonce, valeur) => {
    expect(await avecPhrase(phrase, { enonce, valeur })).toBe("retenu");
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
