/** Base de connaissances lente : l'article continue sans passage, et le journal le dit. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../kb-client", () => ({ retrieveAvecMode: vi.fn() }));

import { retrieveAvecMode } from "../../kb-client";
import { ligneJournalConnaissances } from "../roles/connaissances";
import { DELAI_CONNAISSANCES_MS, lireConnaissancesInternes } from "./connaissances-io";

const demande = { sujet: "Comment ranger les dossiers ?", secteur: null };

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/essai");
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("lecture des connaissances internes", () => {
  it("rend les passages quand la base répond", async () => {
    vi.mocked(retrieveAvecMode).mockResolvedValue({
      modeDemande: "hybrid",
      modeUtilise: "hybrid",
      chunks: [{ type: "guide", title: "Ranger", excerpt: "Un extrait." }],
    } as never);
    const c = await lireConnaissancesInternes(demande);
    expect(c.passages).toEqual([{ type: "guide", titre: "Ranger", extrait: "Un extrait." }]);
    expect(c.erreur).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("base qui ne répond pas : au plus 10 secondes, sans passage, et le journal le dit", async () => {
    expect(DELAI_CONNAISSANCES_MS).toBeLessThanOrEqual(10_000);
    vi.mocked(retrieveAvecMode).mockReturnValue(new Promise(() => undefined));
    let lu: Awaited<ReturnType<typeof lireConnaissancesInternes>> | undefined;
    void lireConnaissancesInternes(demande).then((c) => (lu = c));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(lu?.passages).toEqual([]);
    expect(lu?.mode).toBe("indisponible");
    expect(ligneJournalConnaissances(lu!)).toContain("délai de 10 s dépassé");
    expect(ligneJournalConnaissances(lu!)).toContain("article écrit sans elle");
  });

  it("échec tardif après le délai : aucun rejet non traité", async () => {
    vi.mocked(retrieveAvecMode).mockReturnValue(
      new Promise((_, rejeter) => setTimeout(() => rejeter(new Error("tard")), 30_000)),
    );
    const p = lireConnaissancesInternes(demande);
    await vi.advanceTimersByTimeAsync(31_000);
    expect((await p).erreur).toContain("délai");
  });
});
