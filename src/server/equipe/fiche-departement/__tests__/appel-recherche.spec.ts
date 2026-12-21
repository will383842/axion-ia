import { describe, expect, it, vi } from "vitest";
import { EN_TETE_ORGANISATION } from "../cle-compte-a";
import {
  CONSIGNE_SYSTEME,
  ErreurRecherche,
  FORME_SORTIE,
  MODELE_FICHE,
  construireCorps,
  construireMessage,
  pagesDeLaReponse,
  urlsDepart,
  rechercherFicheDepartement,
} from "../appel-recherche";
import { DOMAINES_AUTORISES } from "../domaines";

const PREFIXE = "aaaaaaaa-1111";
const ENV = { ANTHROPIC_ORG_COMPTE_A: PREFIXE };
const URLS = ["https://www.insee.fr/fr/statistiques/1?geo=DEP-01"];
const SORTIE = { secteurs: [], metiers: [], villes: [], chiffres: [] };

function reponse(corps: unknown, { statut = 200, org = `${PREFIXE}-x` as string | null } = {}) {
  const h = new Headers({ "content-type": "application/json" });
  if (org) h.set(EN_TETE_ORGANISATION, org);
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

const lancer = (f: typeof fetch, maintenant?: () => number) =>
  rechercherFicheDepartement(
    { code: "01", nomDepartement: "Ain", cle: "cle-a", urls: URLS },
    { fetch: f, env: ENV, maintenant },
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
    expect(r.usage).toEqual({ jetonsEntree: 1000, jetonsSortie: 200, recherches: 2 });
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
  it("en-tête d'une autre organisation = erreur compte_inattendu, résultat jeté", async () => {
    const f = vi.fn(async () =>
      reponse(fin(), { org: "bbbbbbbb-2222" }),
    ) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code: "compte_inattendu" });
  });
  it("en-tête absent = compte_inattendu, y compris sur une erreur HTTP", async () => {
    await expect(
      lancer((async () => reponse(fin(), { org: null })) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "compte_inattendu" });
    await expect(
      lancer((async () => reponse("{}", { statut: 500, org: null })) as unknown as typeof fetch),
    ).rejects.toMatchObject({ code: "compte_inattendu" });
  });
  it("compte changé en cours de reprise : arrêt", async () => {
    const reponses = [
      reponse(fin({ stop_reason: "pause_turn" })),
      reponse(fin(), { org: "bbbbbbbb-2222" }),
    ];
    const f = vi.fn(async () => reponses.shift()!) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code: "compte_inattendu" });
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
    [500, "http_500"],
    [402, "credit_epuise"],
  ])("HTTP %s = échec propre %s, sans essai d'une autre clé", async (statut, code) => {
    const f = vi.fn(async () =>
      reponse({ error: { type: "x" } }, { statut }),
    ) as unknown as typeof fetch;
    await expect(lancer(f)).rejects.toMatchObject({ code, facturable: false });
    expect((f as unknown as ReturnType<typeof vi.fn>).mock.calls).toHaveLength(1);
    for (const [, init] of (f as unknown as ReturnType<typeof vi.fn>).mock.calls) {
      expect((init.headers as Record<string, string>)["x-api-key"]).toBe("cle-a");
    }
  });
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
