import { describe, it, expect, vi, afterEach } from "vitest";
import { domaineEmailInexistant } from "./domaine-email-inexistant";

afterEach(() => vi.unstubAllGlobals());
const repond = (v: unknown, ok = true) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, json: async () => v })),
  );

describe("domaineEmailInexistant", () => {
  it("vrai seulement si le serveur dit « non »", async () => {
    repond({ verdict: "non" });
    expect(await domaineEmailInexistant("a@gmial.invalid")).toBe(true);
  });
  it.each([{ verdict: "oui" }, { verdict: "inconnu" }, {}])("faux pour %j", async (v) => {
    repond(v);
    expect(await domaineEmailInexistant("a@exemple.fr")).toBe(false);
  });
  it("faux si la réponse est en erreur ou si le réseau lève : jamais de blocage", async () => {
    repond({ verdict: "non" }, false);
    expect(await domaineEmailInexistant("a@exemple.fr")).toBe(false);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("réseau");
      }),
    );
    expect(await domaineEmailInexistant("a@exemple.fr")).toBe(false);
  });
  it("n'appelle pas le serveur sans domaine plausible", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await domaineEmailInexistant("sans-arobase")).toBe(false);
    expect(await domaineEmailInexistant("a@local")).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});

import { memeDomaineEmail } from "./domaine-email-inexistant";
describe("memeDomaineEmail (défaut 5 : réponse tardive)", () => {
  it("même domaine : oui, casse et espaces ignorés", () => {
    expect(memeDomaineEmail("a@Exemple.fr", " b@exemple.fr ")).toBe(true);
  });
  it("domaine changé depuis : non", () => {
    expect(memeDomaineEmail("a@autre.fr", "a@exemple.fr")).toBe(false);
  });
});
