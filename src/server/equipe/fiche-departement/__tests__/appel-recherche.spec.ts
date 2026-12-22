import { describe, expect, it, vi } from "vitest";
import { creerEtatCles } from "@/server/content-gen/providers/anthropic-keys";
import {
  CONSIGNE_SYSTEME,
  ErreurRecherche,
  FORME_SORTIE,
  MODELE_FICHE,
  construireCorps,
  construireMessage,
  pagesDeLaReponse,
  pireCoutTour,
  JETONS_ENTREE_DEPART,
  JETONS_PAR_OUTIL,
  JETONS_PAR_RECHERCHE,
  MAX_RECHERCHES,
  MAX_LECTURES,
  MAX_TOKENS,
  urlsDepart,
  rechercherFicheDepartement,
  type UsageCumule,
} from "../appel-recherche";
import { DOMAINES_AUTORISES } from "../domaines";
import { METIERS } from "../metiers";
import { reserverCoutFiche } from "../plafonds";

const ENV = { ANTHROPIC_API_KEY: "cle-a" };
const ENV3 = {
  ANTHROPIC_API_KEY: "cle-1",
  ANTHROPIC_API_KEY_2: "cle-2",
  ANTHROPIC_API_KEY_3: "cle-3",
};
const URLS = ["https://www.insee.fr/fr/statistiques/1?geo=DEP-01"];
const SORTIE = { secteurs: [], metiers: [], villes: [], chiffres: [] };

function reponse(corps: unknown, { statut = 200 } = {}) {
  const h = new Headers({ "content-type": "application/json" });
  return new Response(typeof corps === "string" ? corps : JSON.stringify(corps), {
    status: statut,
    headers: h,
  });
}

const fin = (extra: Record<string, unknown> = {}) => ({
  content: [{ type: "text", text: JSON.stringify(SORTIE) }],
  stop_reason: "end_turn",
  usage: { input_tokens: 1000, output_tokens: 200, server_tool_use: { web_search_requests: 2 } },
  ...extra,
});

const lancer = (
  f: typeof fetch,
  maintenant?: () => number,
  extra: {
    plafondParAppelUsd?: number;
    coutReel?: (u: UsageCumule) => number;
    env?: Record<string, string>;
  } = {},
) =>
  rechercherFicheDepartement(
    {
      code: "01",
      nomDepartement: "Ain",
      urls: URLS,
      plafondParAppelUsd: extra.plafondParAppelUsd ?? 1,
    },
    {
      fetch: f,
      env: extra.env ?? ENV,
      etat: creerEtatCles({ journal: () => undefined }),
      maintenant,
      coutReel: extra.coutReel ?? (() => 0),
    },
  );

describe("charge envoyée", () => {
  it("le message est EXACTEMENT le gabarit avec le code, le nom et les adresses", () => {
    expect(construireMessage("01", "Ain", URLS)).toBe(
      [
        "Département : Ain (code 01).",
        "Adresses officielles de départ :",
        "- https://www.insee.fr/fr/statistiques/1?geo=DEP-01",
        "Rends la fiche locale demandée.",
      ].join("\n"),
    );
  });
  it("le corps entier a une forme exacte : modèle, outils bornés, domaines, sortie fermée, pas de temperature", () => {
    const corps = construireCorps({
      code: "01",
      nomDepartement: "Ain",
      urls: URLS,
      mode: "format",
    });
    const outil = (type: string) => ({
      type,
      name: type.startsWith("web_search") ? "web_search" : "web_fetch",
      max_uses: 6,
      allowed_domains: [...DOMAINES_AUTORISES],
      allowed_callers: ["direct"],
    });
    expect(corps).toEqual({
      model: MODELE_FICHE,
      max_tokens: 4000,
      system: CONSIGNE_SYSTEME,
      messages: [{ role: "user", content: construireMessage("01", "Ain", URLS) }],
      tools: [
        outil("web_search_20260318"),
        { ...outil("web_fetch_20260318"), max_content_tokens: 15000 },
      ],
      output_config: { format: { type: "json_schema", schema: FORME_SORTIE } },
    });
    expect("temperature" in corps).toBe(false);
    expect(MODELE_FICHE).toBe("claude-sonnet-5-5");
  });
  it("aucune donnée de personne n'est possible : seul le département varie", () => {
    const a = JSON.stringify(
      construireCorps({
        code: "01",
        nomDepartement: "Ain",
        urls: urlsDepart("01"),
        mode: "format",
      }),
    );
    const b = JSON.stringify(
      construireCorps({
        code: "69",
        nomDepartement: "Rhône",
        urls: urlsDepart("69"),
        mode: "format",
      }),
    );
    expect(
      a.replaceAll("Ain", "X").replaceAll("code 01", "code N").replaceAll("DEP-01", "DEP-N"),
    ).toBe(
      b.replaceAll("Rhône", "X").replaceAll("code 69", "code N").replaceAll("DEP-69", "DEP-N"),
    );
  });
  it("la clé part dans l'en-tête, pas dans le corps", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    await lancer(f);
    const [, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect((init.headers as Record<string, string>)["x-api-key"]).toBe("cle-a");
    expect(String(init.body)).not.toContain("cle-a");
  });
});

describe("rechercherFicheDepartement", () => {
  it("rend la sortie, l'usage cumulé et les pages réellement lues", async () => {
    const lue = {
      type: "web_fetch_tool_result",
      content: {
        type: "web_fetch_result",
        url: URLS[0],
        content: { source: { type: "text", data: "texte de la page" } },
      },
    };
    const f = vi.fn(async () =>
      reponse(fin({ content: [lue, { type: "text", text: JSON.stringify(SORTIE) }] })),
    ) as unknown as typeof fetch;
    const r = await lancer(f);
    expect(r.brut).toEqual(SORTIE);
    expect(r.pages).toEqual([{ url: URLS[0], texte: "texte de la page" }]);
    expect(r.usage).toEqual({ jetonsEntree: 1000, jetonsSortie: 200, recherches: 2, lectures: 1 });
  });
  it("un PDF (base64) revient avec un texte nul", () => {
    const pdf = {
      type: "web_fetch_tool_result",
      content: {
        type: "web_fetch_result",
        url: "https://insee.fr/a.pdf",
        content: { source: { type: "base64", data: "QUJD" } },
      },
    };
    expect(pagesDeLaReponse([pdf])).toEqual([{ url: "https://insee.fr/a.pdf", texte: null }]);
  });
  it("pause_turn : reprise, pages et usage conservés de toutes les reprises", async () => {
    const page = (url: string) => ({
      type: "web_fetch_tool_result",
      content: { type: "web_fetch_result", url, content: { source: { type: "text", data: url } } },
    });
    const reponses = [
      reponse(fin({ stop_reason: "pause_turn", content: [page("https://insee.fr/1")] })),
      reponse(fin({ stop_reason: "pause_turn", content: [page("https://insee.fr/2")] })),
      reponse(
        fin({
          content: [page("https://insee.fr/3"), { type: "text", text: JSON.stringify(SORTIE) }],
        }),
      ),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    const r = await lancer(f);
    expect(r.pages.map((p) => p.url)).toEqual([
      "https://insee.fr/1",
      "https://insee.fr/2",
      "https://insee.fr/3",
    ]);
    expect(r.usage.jetonsEntree).toBe(3000);
    expect(r.reprises).toBe(2);
    const corps2 = JSON.parse(
      String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[1]![1].body),
    );
    expect(corps2.messages).toHaveLength(2);
  });
  it("plus de 3 reprises : arrêt facturable", async () => {
    const f = vi.fn(async () =>
      reponse(fin({ stop_reason: "pause_turn" })),
    ) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code: "reprises_epuisees", facturable: true });
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(4);
  });
  it.each([
    [401, "http_401"],
    [403, "http_403"],
    [429, "http_429"],
    [402, "credit_epuise"],
  ])(
    "HTTP %s = échec propre %s, non facturable, sans essai d'une autre clé",
    async (statut, code) => {
      const f = vi.fn(async () =>
        reponse({ error: { type: "x" } }, { statut }),
      ) as unknown as typeof fetch;
      await expect(lancer(f)).rejects.toMatchObject({ code, facturable: false });
      expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
      for (const [, init] of (f as unknown as ReturnType<typeof vi.fn>).mock.calls) {
        expect((init.headers as Record<string, string>)["x-api-key"]).toBe("cle-a");
      }
    },
  );
  it("400 « credit balance is too low » = credit_epuise", async () => {
    const f = (async () =>
      reponse(
        { error: { message: "Your credit balance is too low" } },
        { statut: 400 },
      )) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code: "credit_epuise" });
  });
  it("400 sur le format de sortie : une seconde tentative par l'outil client, une seule", async () => {
    const reponses = [
      reponse(
        { error: { message: "output_config.format not supported with tools" } },
        { statut: 400 },
      ),
      reponse({
        content: [{ type: "tool_use", name: "rendre_fiche", input: SORTIE }],
        stop_reason: "tool_use",
        usage: { input_tokens: 5, output_tokens: 5 },
      }),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    const r = await lancer(f);
    expect(r.brut).toEqual(SORTIE);
    const corps2 = JSON.parse(
      String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[1]![1].body),
    );
    expect(corps2.output_config).toBeUndefined();
    expect(corps2.tools.at(-1).name).toBe("rendre_fiche");
    const f2 = vi.fn(async () =>
      reponse({ error: {} }, { statut: 400 }),
    ) as unknown as typeof fetch;
    await expect(lancer(f2)).rejects.toMatchObject({ code: "http_400" });
    expect((f2 as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(2);
  });
  it("refus, troncature, JSON illisible, délai total", async () => {
    await expect(
      lancer((async () => reponse(fin({ stop_reason: "refusal" }))) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "refus", facturable: true });
    await expect(
      lancer((async () => reponse(fin({ stop_reason: "max_tokens" }))) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "tronque" });
    await expect(
      lancer((async () =>
        reponse(
          fin({ content: [{ type: "text", text: "pas du json" }] }),
        )) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "reponse_invalide", facturable: true });
    let t = 0;
    const f = vi.fn(async () => {
      t += 241_000;
      return reponse(fin({ stop_reason: "pause_turn" }));
    }) as unknown as typeof fetch;
    await expect(lancer(f, () => t)).rejects.toMatchObject({ code: "delai" });
  });
  it("l'erreur ne porte ni le corps de la réponse ni la clé", async () => {
    const f = (async () =>
      reponse({ error: { message: "secret cle-a" } }, { statut: 401 })) as unknown as typeof fetch;
    const e: unknown = await lancer(f).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurRecherche);
    const erreur = e as ErreurRecherche;
    expect(JSON.stringify([erreur.message, erreur.code])).not.toContain("cle-a");
  });
});

describe("dépense : une demande coupée reste facturable (point 1)", () => {
  it("délai de la demande en vol = facturable, réservation au maximum", async () => {
    const f = (async () => {
      const e = new Error("coupé");
      e.name = "AbortError";
      throw e;
    }) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({
      code: "delai",
      facturable: true,
      coupure: true,
    });
  });
  it("erreur réseau inconnue après envoi = facturable", async () => {
    const f = (async () => {
      throw new Error("réseau");
    }) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code: "inconnue", facturable: true });
  });
  it("5xx = facturable ; 4xx = refus de l'API, non facturable", async () => {
    await expect(
      lancer((async () => reponse({}, { statut: 500 })) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "http_500", facturable: true });
    await expect(
      lancer((async () => reponse({}, { statut: 429 })) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "http_429", facturable: false });
  });
  it("coupure à la reprise : le cumul déjà payé reste dans l'erreur et la réservation au maximum", async () => {
    const reponses = [reponse(fin({ stop_reason: "pause_turn" }))];
    const f = vi.fn(async () => {
      const r = reponses.shift();
      if (r) return r;
      throw new Error("réseau");
    }) as unknown as typeof fetch;
    const e = (await lancer(f).catch((x: unknown) => x)) as ErreurRecherche;
    expect(e).toMatchObject({ code: "inconnue", facturable: true, coupure: true });
    expect(e.usage.jetonsEntree).toBe(1000);
  });
});

describe("budget total de recherches et de lectures (point 2)", () => {
  it("le budget restant diminue à chaque reprise ; à zéro, l'outil n'est plus proposé", async () => {
    const utilise = (n: number, m: number) => ({
      content: [
        ...Array.from({ length: m }, () => ({ type: "server_tool_use", name: "web_fetch" })),
      ],
      stop_reason: "pause_turn",
      usage: { input_tokens: 1, output_tokens: 1, server_tool_use: { web_search_requests: n } },
    });
    const reponses = [
      reponse(utilise(4, 2)),
      reponse(utilise(2, 4)),
      reponse(fin({ usage: { input_tokens: 1, output_tokens: 1 } })),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    await lancer(f);
    const appels = (f as unknown as ReturnType<typeof vi.fn>).mock.calls.map(([, init]) =>
      JSON.parse(String(init.body)),
    );
    const max = (c: { tools?: Array<{ name: string; max_uses: number }> }, nom: string) =>
      c.tools?.find((t) => t.name === nom)?.max_uses;
    expect(max(appels[0], "web_search")).toBe(6);
    expect(max(appels[1], "web_search")).toBe(2);
    expect(max(appels[1], "web_fetch")).toBe(4);
    expect(max(appels[2], "web_search")).toBeUndefined();
    expect(max(appels[2], "web_fetch")).toBeUndefined();
  });
  it("construireCorps sans recherche ni lecture restantes : aucun outil de recherche", () => {
    const c = construireCorps({
      code: "01",
      nomDepartement: "Ain",
      urls: URLS,
      mode: "format",
      restant: { recherches: 0, lectures: 0 },
    });
    expect(c.tools).toBeUndefined();
  });
});

describe("plafond par appel avant chaque reprise (point 3)", () => {
  it("coût réel atteint = arrêt propre, usage rendu pour solder, plus aucune demande", async () => {
    const f = vi.fn(async () =>
      reponse(fin({ stop_reason: "pause_turn" })),
    ) as unknown as typeof fetch;
    const e = (await lancer(f, undefined, {
      plafondParAppelUsd: 0.5,
      coutReel: (u) => (u.jetonsEntree > 0 ? 0.5 : 0),
    }).catch((x: unknown) => x)) as ErreurRecherche;
    expect(e).toMatchObject({ code: "plafond_appel", facturable: true, coupure: false });
    expect(e.usage.jetonsEntree).toBe(1000);
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });
  it("coût sous le plafond : la reprise a lieu", async () => {
    const reponses = [reponse(fin({ stop_reason: "pause_turn" })), reponse(fin())];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    await expect(
      lancer(f, undefined, { plafondParAppelUsd: 0.5, coutReel: () => 0.1 }),
    ).resolves.toBeDefined();
  });
});

describe("plafond par appel : borne cumulative du tour", () => {
  // Coût fictif lisible : 1 USD par million de jetons d'entrée, 1 par million de sortie, 0,01 par recherche.
  const cout = (u: UsageCumule) =>
    u.jetonsEntree / 1e6 + u.jetonsSortie / 1e6 + u.recherches * 0.01;
  it("constantes : une recherche ajoute 20 000 jetons, un outil au plus le plus grand des deux", () => {
    expect(JETONS_PAR_RECHERCHE).toBe(20_000);
    expect(JETONS_PAR_OUTIL).toBe(20_000);
    expect(JETONS_ENTREE_DEPART).toBe(4_000);
  });
  it("pireCoutTour : valeur calculée à la main (N = 5, départ 10 500)", () => {
    // N = 2 recherches + 3 lectures = 5. Entrée = 6 × 10 500 + 20 000 × (5×6/2) = 63 000 + 300 000 = 363 000.
    // Coût = 0,363 + sortie 4 000 → 0,004 + 2 recherches → 0,02 = 0,387.
    const p = pireCoutTour(
      cout,
      { jetonsEntree: 10_000, jetonsSortie: 500 },
      { recherches: 2, lectures: 3 },
    );
    expect(p).toBeCloseTo(0.387, 9);
  });
  it("pireCoutTour : en reprise, le dernier résultat d'outil est compté dans le départ", () => {
    // Départ = 10 500 + 20 000 = 30 500 : entrée = 6 × 30 500 + 300 000 = 483 000 → 0,483 + 0,004 + 0,02.
    const p = pireCoutTour(
      cout,
      { jetonsEntree: 10_000, jetonsSortie: 500 },
      { recherches: 2, lectures: 3 },
      true,
    );
    expect(p).toBeCloseTo(0.507, 9);
  });
  it("pireCoutTour : en reprise, un résultat par outil de la dernière réponse (3 outils)", () => {
    // Départ = 10 500 + 3 × 20 000 = 70 500 : entrée = 6 × 70 500 + 300 000 = 723 000 → 0,723 + 0,004 + 0,02.
    const p = pireCoutTour(
      cout,
      { jetonsEntree: 10_000, jetonsSortie: 500 },
      { recherches: 2, lectures: 3 },
      3,
    );
    expect(p).toBeCloseTo(0.747, 9);
  });
  it("pireCoutTour : premier tour, départ fixe et budget complet (N = 12)", () => {
    // Entrée = 13 × 4 000 + 20 000 × 78 = 52 000 + 1 560 000 = 1 612 000 → 1,612 + 0,004 + 0,06 = 1,676.
    expect(
      pireCoutTour(
        cout,
        { jetonsEntree: 0, jetonsSortie: 0 },
        { recherches: MAX_RECHERCHES, lectures: MAX_LECTURES },
      ),
    ).toBeCloseTo(1.676, 9);
  });
  it("plus un outil n'est proposé : la borne se réduit à un seul passage", () => {
    // N = 0 : entrée = départ seul.
    expect(
      pireCoutTour(
        cout,
        { jetonsEntree: 6_000, jetonsSortie: 100 },
        { recherches: 0, lectures: 0 },
      ),
    ).toBeCloseTo(6_100 / 1e6 + MAX_TOKENS / 1e6, 9);
  });
  it("borne au-dessus du plafond par appel : refus, aucune demande, jamais max(plafond, borne)", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    // Borne du tour 0 = 1,676 : un plafond de 1,6 est refusé même si le coût réel serait bien moindre.
    const e = (await lancer(f, undefined, { plafondParAppelUsd: 1.6, coutReel: cout }).catch(
      (x: unknown) => x,
    )) as ErreurRecherche;
    expect(e).toMatchObject({ code: "plafond_appel", facturable: false, coupure: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("borne égale au plafond : le tour part", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    await expect(
      lancer(f, undefined, { plafondParAppelUsd: 1.676001, coutReel: cout }),
    ).resolves.toBeDefined();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("coût atteint + borne de la reprise au-dessus du plafond : pas de reprise (arrêt propre)", async () => {
    const f = vi.fn(async () =>
      reponse(fin({ stop_reason: "pause_turn" })),
    ) as unknown as typeof fetch;
    // Coût fictif qui ajoute 1 USD dès qu'il y a de l'entrée : tour 0 (jetons nuls au départ) 1,676 + 1 ;
    // la reprise coûte plus que le plafond 3 : atteint 1,0212 + borne 2,408 = 3,43.
    const avecFixe = (u: UsageCumule) => cout(u) + (u.jetonsEntree > 0 ? 1 : 0);
    const e = (await lancer(f, undefined, { plafondParAppelUsd: 3, coutReel: avecFixe }).catch(
      (x: unknown) => x,
    )) as ErreurRecherche;
    expect(e).toMatchObject({ code: "plafond_appel", facturable: true, coupure: false });
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
  });
  it("coût atteint + borne sous le plafond : la reprise a lieu", async () => {
    const reponses = [reponse(fin({ stop_reason: "pause_turn" })), reponse(fin())];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    await expect(
      lancer(f, undefined, { plafondParAppelUsd: 5, coutReel: cout }),
    ).resolves.toBeDefined();
  });
  it("coupure pendant une reprise : l'erreur porte coût atteint + borne du tour coupé", async () => {
    const reponses = [reponse(fin({ stop_reason: "pause_turn" }))];
    const f = vi.fn(async () => {
      const r = reponses.shift();
      if (r) return r;
      throw new Error("réseau");
    }) as unknown as typeof fetch;
    const e = (await lancer(f, undefined, { plafondParAppelUsd: 5, coutReel: cout }).catch(
      (x: unknown) => x,
    )) as ErreurRecherche;
    expect(e).toMatchObject({ coupure: true, facturable: true });
    const atteint = cout(e.usage);
    const pire = pireCoutTour(
      cout,
      { jetonsEntree: 1000, jetonsSortie: 200 },
      { recherches: 4, lectures: 6 },
      2, // deux recherches dans la dernière réponse
    );
    expect(e.coutAuMoinsUsd).toBeCloseTo(atteint + pire, 9);
    expect(e.coutAuMoinsUsd).toBeGreaterThan(atteint);
  });
});

describe("plafond par appel : comparé aussi avant le tour 0", () => {
  it("borne du tour 0 au-dessus du plafond : aucune requête, erreur non facturable", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    const e = (await lancer(f, undefined, {
      plafondParAppelUsd: 0.01,
      coutReel: (u) => u.jetonsEntree / 1e6 + u.jetonsSortie / 1e6 + u.recherches * 0.01,
    }).catch((x: unknown) => x)) as ErreurRecherche;
    expect(e).toMatchObject({ code: "plafond_appel", facturable: false, coupure: false });
    expect(f).not.toHaveBeenCalled();
  });
});

describe("mode format : lecture de la sortie (point 4)", () => {
  it("le dernier bloc de texte est lu d'abord, même si un commentaire le précède", async () => {
    const f = (async () =>
      reponse(
        fin({
          content: [
            { type: "text", text: "Je cherche les chiffres." },
            { type: "text", text: JSON.stringify(SORTIE) },
          ],
        }),
      )) as unknown as typeof fetch;
    expect((await lancer(f)).brut).toEqual(SORTIE);
  });
  it("à défaut, l'ensemble des blocs mis bout à bout", async () => {
    const t = JSON.stringify(SORTIE);
    const f = (async () =>
      reponse(
        fin({
          content: [
            { type: "text", text: t.slice(0, 10) },
            { type: "text", text: t.slice(10) },
          ],
        }),
      )) as unknown as typeof fetch;
    expect((await lancer(f)).brut).toEqual(SORTIE);
  });
});

describe("demande adaptée aux règles du contrôle (point 15)", () => {
  it("les métiers sont une liste fermée ; ni organisme ni unité ne sont demandés au modèle", () => {
    const f = FORME_SORTIE as {
      properties: {
        metiers: { items: { properties: { libelle: { enum: string[] } } } };
        chiffres: { items: { required: string[]; properties: Record<string, unknown> } };
      };
    };
    expect(f.properties.metiers.items.properties.libelle.enum).toEqual(
      METIERS.map((m) => m.libelle),
    );
    expect(f.properties.chiffres.items.required).not.toContain("unite");
    expect(JSON.stringify(FORME_SORTIE)).not.toContain("organisme");
  });
  it("la consigne demande nom du département, année, valeur et indicateur dans l'extrait, et exclut data.gouv.fr", () => {
    for (const mot of [
      "doit nommer le département",
      "son code entre parenthèses",
      "la valeur, l'année",
      "data.gouv.fr",
      "e-mail",
    ]) {
      expect(CONSIGNE_SYSTEME).toContain(mot);
    }
  });
});

describe("rotation commune des clés", () => {
  const cles = (f: typeof fetch) =>
    (f as unknown as ReturnType<typeof vi.fn>).mock.calls.map(
      ([, init]) => (init.headers as Record<string, string>)["x-api-key"],
    );
  /** Une réponse par clé : le statut du compte qui répond avec la clé reçue. */
  const parCle =
    (statuts: Record<string, number>, suite: () => Response = () => reponse(fin())) =>
    async (_u: unknown, init?: RequestInit) => {
      const cle = (init!.headers as Record<string, string>)["x-api-key"]!;
      const s = statuts[cle];
      return s ? reponse({ error: { type: "x" } }, { statut: s }) : suite();
    };

  it("première clé épuisée : la deuxième est utilisée", async () => {
    const f = vi.fn(parCle({ "cle-1": 402 })) as unknown as typeof fetch;
    const r = await lancer(f, undefined, { env: ENV3 });
    expect(r.brut).toEqual(SORTIE);
    expect(cles(f)).toEqual(["cle-1", "cle-2"]);
  });
  it("crédit épuisé signalé par un 400 : clé suivante aussi", async () => {
    let n = 0;
    const f = vi.fn(async () =>
      n++ === 0
        ? reponse({ error: { message: "Your credit balance is too low" } }, { statut: 400 })
        : reponse(fin()),
    ) as unknown as typeof fetch;
    await lancer(f, undefined, { env: ENV3 });
    expect(cles(f)).toEqual(["cle-1", "cle-2"]);
  });
  it("clé refusée (401) : clé suivante", async () => {
    const f = vi.fn(parCle({ "cle-1": 401 })) as unknown as typeof fetch;
    await lancer(f, undefined, { env: ENV3 });
    expect(cles(f)).toEqual(["cle-1", "cle-2"]);
  });
  it("deux clés épuisées : la troisième", async () => {
    const f = vi.fn(parCle({ "cle-1": 402, "cle-2": 402 })) as unknown as typeof fetch;
    await lancer(f, undefined, { env: ENV3 });
    expect(cles(f)).toEqual(["cle-1", "cle-2", "cle-3"]);
  });
  it("les trois indisponibles : cles_indisponibles, non facturable, sans coupure, sans clé dans l'erreur", async () => {
    const f = vi.fn(
      parCle({ "cle-1": 402, "cle-2": 401, "cle-3": 402 }),
    ) as unknown as typeof fetch;
    const e: unknown = await lancer(f, undefined, { env: ENV3 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(ErreurRecherche);
    expect(e).toMatchObject({ code: "cles_indisponibles", facturable: false, coupure: false });
    expect(cles(f)).toEqual(["cle-1", "cle-2", "cle-3"]);
    expect(JSON.stringify([(e as Error).message, (e as ErreurRecherche).code])).not.toMatch(
      /cle-\d|sk-ant/,
    );
  });
  it("aucune clé configurée : cles_indisponibles, aucun appel", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    await expect(lancer(f, undefined, { env: {} })).rejects.toMatchObject({
      code: "cles_indisponibles",
      facturable: false,
    });
    expect(f).not.toHaveBeenCalled();
  });
  it("429 : aucun changement de clé", async () => {
    const f = vi.fn(parCle({ "cle-1": 429 })) as unknown as typeof fetch;
    await expect(lancer(f, undefined, { env: ENV3 })).rejects.toMatchObject({
      code: "http_429",
      facturable: false,
    });
    expect(cles(f)).toEqual(["cle-1"]);
  });
  it("5xx, délai, coupure : aucun changement de clé", async () => {
    const f5 = vi.fn(parCle({ "cle-1": 503 })) as unknown as typeof fetch;
    await expect(lancer(f5, undefined, { env: ENV3 })).rejects.toMatchObject({
      code: "http_503",
      facturable: true,
    });
    expect(cles(f5)).toEqual(["cle-1"]);
    const fc = vi.fn(async () => {
      throw new Error("réseau");
    }) as unknown as typeof fetch;
    await expect(lancer(fc, undefined, { env: ENV3 })).rejects.toMatchObject({ code: "inconnue" });
    expect(fc).toHaveBeenCalledTimes(1);
  });
  it("épuisement pendant une reprise : arrêt propre, même clé, coût compté, aucune autre clé", async () => {
    const reponses = [
      reponse(fin({ stop_reason: "pause_turn" })),
      reponse({ error: { type: "x" } }, { statut: 402 }),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    const e: unknown = await lancer(f, undefined, { env: ENV3 }).catch((x: unknown) => x);
    expect(e).toMatchObject({ code: "credit_epuise", facturable: true, coupure: false });
    expect((e as ErreurRecherche).usage).toEqual({
      jetonsEntree: 1000,
      jetonsSortie: 200,
      recherches: 2,
      lectures: 0,
    });
    expect(cles(f)).toEqual(["cle-1", "cle-1"]);
  });
  it("crédit épuisé en reprise : clé marquée dans l'état partagé, usage rendu, aucun appel suivant", async () => {
    const reponses = [
      reponse(fin({ stop_reason: "pause_turn" })),
      reponse({ error: { type: "x" } }, { statut: 402 }),
    ];
    const f = vi.fn(async () => reponses.shift() ?? reponse(fin())) as unknown as typeof fetch;
    const etat = creerEtatCles({ journal: () => undefined });
    const deps = { fetch: f, env: ENV3, etat, coutReel: () => 0 };
    const p = { code: "01", nomDepartement: "Ain", urls: URLS, plafondParAppelUsd: 1 };
    const e: unknown = await rechercherFicheDepartement(p, deps).catch((x: unknown) => x);
    expect(e).toMatchObject({ code: "credit_epuise", facturable: true, coupure: false });
    expect((e as ErreurRecherche).usage.jetonsEntree).toBe(1000);
    expect(await etat.motif(1)).toBe("epuisee");
    await rechercherFicheDepartement(p, deps).catch(() => undefined);
    expect(cles(f)).toEqual(["cle-1", "cle-1", "cle-2"]);
  });
  it("après un premier succès, la clé qui a répondu est gardée à chaque reprise (même après un changement)", async () => {
    const reponses = [
      reponse({ error: { type: "x" } }, { statut: 402 }),
      reponse(fin({ stop_reason: "pause_turn" })),
      reponse(fin({ stop_reason: "pause_turn" })),
      reponse(fin()),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    await lancer(f, undefined, { env: ENV3 });
    expect(cles(f)).toEqual(["cle-1", "cle-2", "cle-2", "cle-2"]);
  });
  it("une seule réservation, malgré le changement de clé", async () => {
    const creations: unknown[] = [];
    const tx = {
      $executeRaw: async () => 0,
      siteSetting: {
        findUnique: async ({ where }: { where: { key: string } }) => ({
          value:
            where.key === "equipe.fiches_departement"
              ? { actif: true, depuis: "2026-12-01T00:00:00.000Z" }
              : { jourUsd: 3, moisUsd: 10, parAppelUsd: 2 },
        }),
      },
      costLedger: {
        aggregate: async () => ({ _sum: { costUsd: 0 } }),
        create: async ({ data }: { data: unknown }) => {
          creations.push(data);
          return { id: "r1" };
        },
      },
    };
    const db = { $transaction: async <T>(fn: (t: typeof tx) => Promise<T>) => fn(tx) };
    const r = await reserverCoutFiche("01", new Date("2026-12-21T10:00:00Z"), db as never);
    expect(r.ok).toBe(true);
    const f = vi.fn(parCle({ "cle-1": 402, "cle-2": 402 })) as unknown as typeof fetch;
    await lancer(f, undefined, { env: ENV3 });
    expect(cles(f)).toHaveLength(3);
    expect(creations).toHaveLength(1);
  });
});

describe("plafond par appel pris sur la réservation", () => {
  const cout = (u: UsageCumule) =>
    u.jetonsEntree / 1e6 + u.jetonsSortie / 1e6 + u.recherches * 0.01;
  const appeler = (
    f: typeof fetch,
    plafonds: Partial<Parameters<typeof rechercherFicheDepartement>[0]>,
  ) =>
    rechercherFicheDepartement(
      { code: "01", nomDepartement: "Ain", urls: URLS, ...plafonds },
      {
        fetch: f,
        env: ENV,
        etat: creerEtatCles({ journal: () => undefined }),
        coutReel: cout,
      },
    );
  it("le montant réservé est le plafond : sous la borne, aucune requête", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    const e = await appeler(f, {
      reservation: { ok: true, id: "r1", reserveUsd: 1.6 },
      plafondParAppelUsd: 100,
    }).catch((x: unknown) => x);
    expect(e).toMatchObject({ code: "plafond_appel", facturable: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("réservation suffisante (ou seulement `reserveUsd`) : l'appel a lieu", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    await expect(appeler(f, { reservation: { reserveUsd: 5 } })).resolves.toBeDefined();
    await expect(
      appeler(f, { reservation: { ok: true, id: "r1", reserveUsd: 5 } }),
    ).resolves.toBeDefined();
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("réservation refusée, ou ni réservation ni plafond : aucune requête", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    await expect(
      appeler(f, { reservation: { ok: false, motif: "plafond_jour" }, plafondParAppelUsd: 100 }),
    ).rejects.toMatchObject({ code: "plafond_appel", facturable: false });
    await expect(appeler(f, {})).rejects.toMatchObject({ code: "plafond_appel" });
    expect(f).not.toHaveBeenCalled();
  });
  it("ancienne forme `plafondParAppelUsd` toujours acceptée", async () => {
    const f = vi.fn(async () => reponse(fin())) as unknown as typeof fetch;
    await expect(appeler(f, { plafondParAppelUsd: 5 })).resolves.toBeDefined();
  });
});
