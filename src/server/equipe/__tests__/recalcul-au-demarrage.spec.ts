// @vitest-environment node
// Recalcul des pages d'équipe au démarrage : essais bornés, garde-fous, aucun secret journalisé.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const SECRET = "valeur-de-test-a-ne-jamais-journaliser";
const BASE = "http://127.0.0.1:4321";
const ROUTE = `${BASE}/api/internal/revalider-equipe`;
const PAGE = `${BASE}/fr/equipe`;

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let journaux: string[] = [];

async function demarrer(): Promise<void> {
  const { demarrerRecalculEquipeAuDemarrage } = await import("../recalcul-au-demarrage");
  demarrerRecalculEquipeAuDemarrage();
}

const reponse = (status: number) => new Response(status === 200 ? "ok" : null, { status });
const refusee = () =>
  Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } });
const urls = () => fetchMock.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("axion.equipe.recalculAuDemarrage")];
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@base:5432/x");
  vi.stubEnv("REVALIDATE_SECRET", SECRET);
  vi.stubEnv("EQUIPE_RECALCUL_DEMARRAGE", "");
  vi.stubEnv("PORT", "4321");
  fetchMock.mockReset().mockImplementation(async () => reponse(200));
  vi.stubGlobal("fetch", fetchMock);
  journaux = [];
  for (const niveau of ["log", "warn", "error"] as const) {
    vi.spyOn(console, niveau).mockImplementation((...args: unknown[]) => {
      journaux.push(args.map(String).join(" "));
    });
  }
});

afterEach(() => {
  // Aucun secret dans aucun journal, quel que soit le scénario.
  expect(journaux.join("\n")).not.toContain(SECRET);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("recalcul des pages d'équipe au démarrage", () => {
  it("nominal : rien avant 1 s, puis POST avec le secret et GET de la page", async () => {
    await demarrer();
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(urls()).toEqual([ROUTE, PAGE]);
    const init = fetchMock.mock.calls[0]![1];
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("manual");
    expect(init.headers).toEqual({ "X-Revalidate-Secret": SECRET });
    expect(fetchMock.mock.calls[1]![1].redirect).toBe("manual");
  });

  it("serveur pas encore prêt, puis prêt", async () => {
    fetchMock.mockRejectedValueOnce(refusee()).mockRejectedValueOnce(refusee());
    await demarrer();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(urls()).toEqual([ROUTE, ROUTE, ROUTE, PAGE]);
  });

  it("500 puis 200 : on réessaie", async () => {
    fetchMock.mockResolvedValueOnce(reponse(500));
    await demarrer();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(urls()).toEqual([ROUTE, ROUTE, PAGE]);
  });

  it.each([401, 301, 307, 308])("HTTP %i : échec noté, un seul essai, pas de GET", async (s) => {
    fetchMock.mockImplementation(async () => reponse(s));
    await demarrer();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(urls()).toEqual([ROUTE]);
    expect(journaux.join("\n")).toContain(`HTTP ${s}`);
  });

  it("abandonne au bout du temps prévu (500 permanent)", async () => {
    fetchMock.mockImplementation(async () => reponse(500));
    await demarrer();
    await vi.advanceTimersByTimeAsync(121_000);
    const essais = fetchMock.mock.calls.length;
    expect(essais).toBeGreaterThan(5);
    expect(essais).toBeLessThan(40);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(essais);
    expect(journaux.join("\n")).toContain("recalcul non fait (HTTP 500)");
  });

  it("requête qui ne répond jamais : coupée, et la durée totale reste bornée", async () => {
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise((_ok, ko) => {
          init.signal!.addEventListener("abort", () =>
            ko(new DOMException("coupée", "AbortError")),
          );
        }),
    );
    await demarrer();
    await vi.advanceTimersByTimeAsync(121_000);
    const essais = fetchMock.mock.calls.length;
    expect(essais).toBeGreaterThan(1);
    expect(essais).toBeLessThanOrEqual(5);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(essais);
    expect(journaux.join("\n")).toContain("AbortError");
  });

  it("le message d'une erreur réseau n'est jamais recopié (il peut contenir le secret)", async () => {
    fetchMock.mockRejectedValue(new TypeError(`en-tête invalide : "${SECRET}"`));
    await demarrer();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(journaux.join("\n")).toContain("recalcul non fait (TypeError)");
  });

  it("GET de la page en redirection : noté, sans nouvel essai", async () => {
    fetchMock.mockResolvedValueOnce(reponse(200)).mockResolvedValueOnce(reponse(307));
    await demarrer();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(urls()).toEqual([ROUTE, PAGE]);
    expect(journaux.join("\n")).toContain("non préparée : HTTP 307");
  });

  it.each([
    ["un 503", () => fetchMock.mockResolvedValueOnce(reponse(503))],
    ["une erreur réseau", () => fetchMock.mockRejectedValueOnce(refusee())],
  ])("GET de la page sur %s : un second essai, puis « prête »", async (_nom, premierGet) => {
    fetchMock.mockResolvedValueOnce(reponse(200));
    premierGet();
    await demarrer();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(urls()).toEqual([ROUTE, PAGE, PAGE]);
    expect(journaux.join("\n")).toContain("/fr/equipe prête");
    expect(journaux.join("\n")).not.toContain("non préparée");
  });

  it("GET de la page en 500 permanent : deux essais seulement, jamais « prête »", async () => {
    fetchMock.mockResolvedValueOnce(reponse(200)).mockImplementation(async () => reponse(500));
    await demarrer();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(urls()).toEqual([ROUTE, PAGE, PAGE]);
    expect(journaux.join("\n")).toContain("pages d'équipe invalidées");
    expect(journaux.join("\n")).toContain("non préparée : HTTP 500");
    expect(journaux.join("\n")).not.toContain("prête");
  });

  it("« prête » n'est écrit qu'après un GET à 200", async () => {
    let repondre: (r: Response) => void = () => {};
    fetchMock
      .mockResolvedValueOnce(reponse(200))
      .mockImplementationOnce(() => new Promise<Response>((ok) => (repondre = ok)));
    await demarrer();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(journaux.join("\n")).toContain("pages d'équipe invalidées");
    expect(journaux.join("\n")).not.toContain("prête");
    repondre(reponse(200));
    await vi.advanceTimersByTimeAsync(0);
    expect(journaux.join("\n")).toContain("/fr/equipe prête");
  });

  it.each([
    ["hors production", "NODE_ENV", "test"],
    ["au build", "DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub"],
    ["coupe-circuit", "EQUIPE_RECALCUL_DEMARRAGE", "false"],
    ["secret absent", "REVALIDATE_SECRET", ""],
  ])("garde-fou %s : aucun appel", async (_nom, cle, valeur) => {
    vi.stubEnv(cle, valeur);
    await demarrer();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("secret absent : un avertissement", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    await demarrer();
    expect(journaux.join("\n")).toContain("REVALIDATE_SECRET absent");
  });

  it("une seule exécution par processus, même module rechargé", async () => {
    await demarrer();
    await demarrer();
    vi.resetModules();
    await demarrer();
    await vi.advanceTimersByTimeAsync(3 * 60_000);
    expect(urls()).toEqual([ROUTE, PAGE]);
  });
});
