import { describe, expect, it, vi } from "vitest";
import { suivreRedirectionsSures, urlHttpsPublique } from "../hote-public";

const publique = async () => ["93.184.216.34"];
const reponse = (status: number, location?: string) =>
  new Response(null, { status, ...(location ? { headers: { location } } : {}) });

describe("urlHttpsPublique", () => {
  it.each([
    "http://www.insee.fr/page",
    "https://localhost/x",
    "https://127.0.0.1/x",
    "https://10.1.2.3/x",
    "https://192.168.0.1/x",
    "https://169.254.169.254/latest",
    "https://[::1]/x",
    "https://2130706433/x",
    "ftp://www.insee.fr/x",
    "pas une url",
  ])("refuse %s", (u) => expect(urlHttpsPublique(u)).toBe(false));

  it("admet une page https publique", () => {
    expect(urlHttpsPublique("https://www.insee.fr/fr/statistiques")).toBe(true);
  });
});

describe("suivreRedirectionsSures", () => {
  it.each(["https://127.0.0.1/x", "https://localhost/x", "http://www.insee.fr/x"])(
    "refuse une redirection vers %s sans la suivre",
    async (cible) => {
      const requeter = vi.fn(async () => reponse(302, cible));
      await expect(
        suivreRedirectionsSures("https://www.insee.fr/a", { requeter, resoudre: publique }),
      ).rejects.toThrow();
      expect(requeter).toHaveBeenCalledTimes(1);
    },
  );
  it("refuse un nom public qui résout vers une adresse privée, au saut suivant aussi", async () => {
    const requeter = vi.fn(async () => reponse(301, "https://piege.example.org/x"));
    const resoudre = async (h: string) =>
      h === "piege.example.org" ? ["10.0.0.5"] : ["93.184.216.34"];
    await expect(
      suivreRedirectionsSures("https://www.insee.fr/a", { requeter, resoudre }),
    ).rejects.toThrow();
    expect(requeter).toHaveBeenCalledTimes(1);
  });
  it("suit une redirection publique", async () => {
    const requeter = vi
      .fn()
      .mockResolvedValueOnce(reponse(301, "/b"))
      .mockResolvedValueOnce(reponse(200));
    const r = await suivreRedirectionsSures("https://www.insee.fr/a", {
      requeter,
      resoudre: publique,
    });
    expect(r.urlFinale).toBe("https://www.insee.fr/b");
    expect(r.reponse.status).toBe(200);
  });
});
