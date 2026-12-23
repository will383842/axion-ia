import { beforeEach, describe, expect, it, vi } from "vitest";

const { trouver, alerte } = vi.hoisted(() => ({ trouver: vi.fn(), alerte: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findUnique: trouver } } }));
vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://axion-ia.com/" }));
vi.mock("@/lib/telegram", () => ({ alertIncident: alerte }));

import { jetonApercuValide } from "@/lib/equipe/apercu-signe";
import { rendrePagePublique } from "../rendu-page";

const reponse = (corps: string, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, text: async () => corps }) as unknown as Response;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_SECRET", "s".repeat(40));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "info").mockImplementation(() => undefined);
  trouver.mockResolvedValue({ slug: "julie-annecy" });
});

describe("rendrePagePublique", () => {
  it("fiche publiée : lit l'aperçu signé de /fr/equipe/<slug> et rend le HTML et l'adresse sans jeton", async () => {
    const fetcher = vi.fn().mockResolvedValue(reponse("<html>ok</html>"));
    const r = await rendrePagePublique("m1", fetcher as never);
    expect(r).toEqual({
      html: "<html>ok</html>",
      url: "https://axion-ia.com/fr/equipe/julie-annecy",
    });
    const lue = new URL(fetcher.mock.calls[0]![0] as string);
    expect(lue.origin + lue.pathname).toBe("https://axion-ia.com/fr/equipe/julie-annecy");
    expect(jetonApercuValide("m1", lue.searchParams.get("apercu"))).toBe(true);
    expect(jetonApercuValide("autre", lue.searchParams.get("apercu"))).toBe(false);
    expect(r!.url).not.toContain("apercu");
    expect(alerte).not.toHaveBeenCalled();
  });
  it("404 d'une fiche publiée : null + alerte", async () => {
    const fetcher = vi.fn().mockResolvedValue(reponse("", 404));
    expect(await rendrePagePublique("m1", fetcher as never)).toBeNull();
    expect(alerte).toHaveBeenCalledTimes(1);
    expect(alerte.mock.calls[0]![1].error).toContain("réponse 404");
  });
  it("erreur réseau : null + alerte, jamais d'exception", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("ECONNRESET"));
    expect(await rendrePagePublique("m1", fetcher as never)).toBeNull();
    expect(alerte.mock.calls[0]![1].error).toContain("ECONNRESET");
  });
  it("délai dépassé : null + alerte", async () => {
    const fetcher = vi.fn().mockRejectedValue(
      Object.assign(new Error("The operation was aborted due to timeout"), {
        name: "TimeoutError",
      }),
    );
    expect(await rendrePagePublique("m1", fetcher as never)).toBeNull();
    expect(alerte).toHaveBeenCalledTimes(1);
  });
  it("fiche sans slug : null + alerte, aucune requête", async () => {
    trouver.mockResolvedValue({ slug: null });
    const fetcher = vi.fn();
    expect(await rendrePagePublique("m1", fetcher as never)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(alerte).toHaveBeenCalledTimes(1);
  });
  it("fiche introuvable : null + alerte", async () => {
    trouver.mockResolvedValue(null);
    expect(await rendrePagePublique("m1", vi.fn() as never)).toBeNull();
    expect(alerte).toHaveBeenCalledTimes(1);
  });
  it("fiche NON publiée (cas courant, avant la mise en ligne) : l'aperçu signé est lu, HTML rendu, aucune alerte", async () => {
    trouver.mockResolvedValue({ slug: "julie-annecy" });
    const fetcher = vi.fn().mockResolvedValue(reponse("<html>brouillon</html>"));
    const r = await rendrePagePublique("m1", fetcher as never);
    expect(r?.html).toBe("<html>brouillon</html>");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(alerte).not.toHaveBeenCalled();
  });
  it("aucun secret exploitable : null + alerte, aucune requête", async () => {
    vi.stubEnv("AUTH_SECRET", "");
    const fetcher = vi.fn();
    expect(await rendrePagePublique("m1", fetcher as never)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    expect(alerte).toHaveBeenCalledTimes(1);
  });
});
