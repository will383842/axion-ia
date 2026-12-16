// A0-01 : `delaiMs` facultatif sur l'appel du modèle. Absent : 60 s et corps identiques à avant.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../providers/anthropic-rotation-partagee", () => ({
  appelerAnthropicAvecCles: async (f: (cle: string) => Promise<Response>) => f("cle-fictive"),
}));

import { ErreurModele, appelerModele } from "../appel-modele";

const BASE = { modele: "m", systeme: "s", message: "x", maxTokens: 10 };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("délai de l'appel", () => {
  it("par défaut 60 000 ms", async () => {
    const set = vi.spyOn(globalThis, "setTimeout");
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ content: [{ type: "text", text: "{}" }], usage: {} })),
      ),
    );
    await appelerModele(BASE);
    expect(set.mock.calls.some((c) => c[1] === 60_000)).toBe(true);
  });
  it("avec delaiMs : le délai demandé, et l'appel qui ne répond pas rend « delai »", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_u: unknown, init: { signal: AbortSignal }) =>
          new Promise((_r, rej) =>
            init.signal.addEventListener("abort", () =>
              rej(Object.assign(new Error("a"), { name: "AbortError" })),
            ),
          ),
      ),
    );
    const p = appelerModele({ ...BASE, delaiMs: 20_000 });
    const attendu = expect(p).rejects.toMatchObject({ code: "delai" });
    await vi.advanceTimersByTimeAsync(19_999);
    await vi.advanceTimersByTimeAsync(2);
    await attendu;
    expect(ErreurModele).toBeDefined();
  });
  it("le corps de la requête est identique avec ou sans delaiMs", async () => {
    const corps: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: unknown, init: { body: string }) => {
        corps.push(init.body);
        return new Response(JSON.stringify({ content: [{ type: "text", text: "{}" }], usage: {} }));
      }),
    );
    await appelerModele(BASE);
    await appelerModele({ ...BASE, delaiMs: 20_000 });
    expect(corps[0]).toBe(corps[1]);
  });
});
