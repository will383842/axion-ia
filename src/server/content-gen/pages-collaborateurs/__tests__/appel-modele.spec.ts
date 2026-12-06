import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../providers/anthropic-rotation-partagee", () => ({
  appelerAnthropicAvecCles: <T>(appel: (cle: string) => Promise<T>) => appel("cle-de-test"),
}));

import { appelerModele, ErreurModele } from "../appel-modele";

const BASE = {
  modele: "claude-sonnet-5-5",
  systeme: "Système.",
  message: "Bonjour.",
  maxTokens: 1500,
};

function simulerReponse(json: unknown, statut = 200): ReturnType<typeof vi.fn> {
  const f = vi.fn(async () => new Response(JSON.stringify(json), { status: statut }));
  vi.stubGlobal("fetch", f);
  return f;
}
const OK = {
  content: [{ type: "text", text: "{}" }],
  stop_reason: "end_turn",
  usage: { input_tokens: 10, output_tokens: 5 },
};
function corps(f: ReturnType<typeof vi.fn>): string {
  return (f.mock.calls[0] as unknown as [string, { body: string }])[1].body;
}

afterEach(() => vi.unstubAllGlobals());

describe("appelerModele : corps de la requête", () => {
  it("sans les nouveaux paramètres, le corps est IDENTIQUE à celui d'avant (instantané)", async () => {
    const f = simulerReponse(OK);
    const r = await appelerModele(BASE);
    expect(corps(f)).toBe(
      '{"model":"claude-sonnet-5-5","max_tokens":1500,"system":"Système.","messages":[{"role":"user","content":"Bonjour."}]}',
    );
    expect(r).toEqual({ texte: "{}", jetonsEntree: 10, jetonsSortie: 5 });
  });

  it("effort ⇒ output_config.effort", async () => {
    const f = simulerReponse(OK);
    await appelerModele({ ...BASE, effort: "high" });
    expect(JSON.parse(corps(f)).output_config).toEqual({ effort: "high" });
  });

  it("schema ⇒ output_config.format (json_schema)", async () => {
    const f = simulerReponse(OK);
    const schema = { type: "object", properties: {}, additionalProperties: false };
    await appelerModele({ ...BASE, schema });
    expect(JSON.parse(corps(f)).output_config).toEqual({ format: { type: "json_schema", schema } });
  });

  it("effort et schema ensemble", async () => {
    const f = simulerReponse(OK);
    const schema = { type: "object" };
    await appelerModele({ ...BASE, effort: "low", schema });
    expect(JSON.parse(corps(f)).output_config).toEqual({
      effort: "low",
      format: { type: "json_schema", schema },
    });
  });

  it("image ⇒ bloc image AVANT le texte", async () => {
    const f = simulerReponse(OK);
    await appelerModele({ ...BASE, image: { mediaType: "image/webp", base64: "QUJD" } });
    expect(JSON.parse(corps(f)).messages).toEqual([
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/webp", data: "QUJD" } },
          { type: "text", text: "Bonjour." },
        ],
      },
    ]);
  });

  it("jamais de temperature, quels que soient les paramètres", async () => {
    const f = simulerReponse(OK);
    await appelerModele({ ...BASE, effort: "medium", schema: { type: "object" } });
    expect(corps(f)).not.toContain("temperature");
  });
});

describe("appelerModele : codes d'erreur", () => {
  it("stop_reason refusal ⇒ ErreurModele('refus'), sans journaliser l'explication", async () => {
    simulerReponse({
      content: [],
      stop_reason: "refusal",
      stop_details: {
        type: "refusal",
        category: "cyber",
        explanation: "texte de la page : secret",
      },
      usage: { input_tokens: 1, output_tokens: 0 },
    });
    const avert = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(appelerModele(BASE)).rejects.toMatchObject({ code: "refus" });
    const journal = JSON.stringify(avert.mock.calls);
    expect(journal).toContain("cyber");
    expect(journal).not.toContain("secret");
    avert.mockRestore();
  });

  it("stop_reason max_tokens ⇒ ErreurModele('tronque')", async () => {
    simulerReponse({ ...OK, stop_reason: "max_tokens" });
    await expect(appelerModele(BASE)).rejects.toBeInstanceOf(ErreurModele);
    await expect(appelerModele(BASE)).rejects.toMatchObject({ code: "tronque" });
  });

  it("les codes existants sont inchangés (http_<statut>)", async () => {
    simulerReponse({}, 429);
    await expect(appelerModele(BASE)).rejects.toMatchObject({ code: "http_429" });
  });
});
