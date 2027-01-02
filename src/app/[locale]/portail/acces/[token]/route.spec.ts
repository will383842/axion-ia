import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/server/qualiopi/portail/portail-service", () => ({ verifierToken: vi.fn() }));
vi.mock("@/server/qualiopi/portail/cookie", () => ({
  setPortailCookie: vi.fn(),
  getPortailToken: vi.fn(),
}));
vi.mock("@/server/qualiopi/portail/session-portail", () => ({
  estJetonDeSession: (j: string) => j.startsWith("s."),
  ouvrirSessionPortail: vi.fn(),
  fermerSessionPortail: vi.fn(),
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn().mockResolvedValue({ allowed: true }),
}));
vi.mock("@/server/qualiopi/portail/ouvertures-espace", () => ({ tracerOuvertureEspace: vi.fn() }));

import { verifierToken } from "@/server/qualiopi/portail/portail-service";
import { getPortailToken, setPortailCookie } from "@/server/qualiopi/portail/cookie";
import {
  fermerSessionPortail,
  ouvrirSessionPortail,
} from "@/server/qualiopi/portail/session-portail";
import { tracerOuvertureEspace } from "@/server/qualiopi/portail/ouvertures-espace";
import { GET } from "./route";

const verif = verifierToken as ReturnType<typeof vi.fn>;
const trace = tracerOuvertureEspace as ReturnType<typeof vi.fn>;
const ouvrir = ouvrirSessionPortail as ReturnType<typeof vi.fn>;
const ancienCookie = getPortailToken as ReturnType<typeof vi.fn>;
const SESSION = { jeton: "s.session", expiresAt: new Date("2030-01-01T00:00:00Z") };
const appel = (headers: Record<string, string> = {}) =>
  GET(new NextRequest("https://axion-ia.com/fr/portail/acces/tok", { headers }), {
    params: Promise.resolve({ locale: "fr", token: "tok" }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  verif.mockResolvedValue({ traineeId: "t1" });
  ouvrir.mockResolvedValue(SESSION);
  ancienCookie.mockResolvedValue(null);
});

describe("portail/acces/[token] — trace d'ouverture", () => {
  it("jeton valide : cookie, trace (origine par les en-têtes), 302 vers mon-espace", async () => {
    const r = await appel({
      "user-agent": "Mozilla/5.0 Chrome/130",
      "sec-fetch-user": "?1",
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
    });
    expect(setPortailCookie).toHaveBeenCalledWith(SESSION.jeton, SESSION.expiresAt);
    expect(trace).toHaveBeenCalledWith("t1", "navigateur");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toMatch(/\/fr\/portail\/mon-espace$/);
  });

  it("aperçu automatique : origine apercu_automatique", async () => {
    await appel({ "user-agent": "Slackbot" });
    expect(trace).toHaveBeenCalledWith("t1", "apercu_automatique");
  });

  it("jeton invalide : aucune trace, redirection vers acces-invalide", async () => {
    verif.mockResolvedValue(null);
    const r = await appel();
    expect(trace).not.toHaveBeenCalled();
    expect(r.headers.get("location")).toMatch(/acces-invalide$/);
  });

  it("la trace est fail-soft : sa promesse ne casse pas l'accès (contrat du service)", async () => {
    trace.mockResolvedValue(undefined);
    expect((await appel()).status).toBe(302);
  });
});

describe("portail/acces/[token] — destination nommée (REFONTE-517)", () => {
  const versQuoi = async (requete: string) => {
    const r = await GET(new NextRequest(`https://axion-ia.com/fr/portail/acces/tok${requete}`), {
      params: Promise.resolve({ locale: "fr", token: "tok" }),
    });
    expect(r.status).toBe(302);
    return new URL(r.headers.get("location") as string);
  };

  it("`vers=documents` ouvre « Mes documents », cookie posé et trace faite", async () => {
    const url = await versQuoi("?vers=documents");
    expect(url.pathname).toBe("/fr/portail/mon-espace/documents");
    expect(url.search).toBe("");
    expect(setPortailCookie).toHaveBeenCalledWith(SESSION.jeton, SESSION.expiresAt);
    expect(trace).toHaveBeenCalledWith("t1", expect.any(String));
  });

  it.each([
    ["absente", ""],
    ["vide", "?vers="],
    ["inconnue", "?vers=formations"],
    ["casse différente", "?vers=Documents"],
    ["nom du paramètre en majuscules", "?VERS=documents"],
    ["répétée", "?vers=documents&vers=documents"],
    ["répétée et hostile", "?vers=documents&vers=//exemple.test"],
    ["adresse complète", "?vers=https://exemple.test"],
    ["adresse sans protocole", "?vers=//exemple.test"],
    ["remontée de chemin", "?vers=documents/../.."],
    ["barres encodées", "?vers=%2F%2F"],
    ["chemin", "?vers=/portail/mon-espace/documents"],
    ["propriété du prototype", "?vers=__proto__"],
    ["méthode du prototype", "?vers=toString"],
  ])("valeur %s : accueil de l'espace, sans erreur", async (_cas, requete) => {
    const url = await versQuoi(requete);
    const accueil = await versQuoi("");
    expect(url.href).toBe(accueil.href);
    expect(url.pathname).toBe("/fr/portail/mon-espace");
  });

  it("jeton refusé AVEC `vers` : page de refus, ni cookie ni trace", async () => {
    verif.mockResolvedValue(null);
    const url = await versQuoi("?vers=documents");
    expect(url.pathname).toBe("/fr/portail/acces-invalide");
    expect(url.search).toBe("");
    expect(setPortailCookie).not.toHaveBeenCalled();
    expect(trace).not.toHaveBeenCalled();
  });
});

describe("portail/acces/[token] — le lien est échangé contre une session (REFONTE-524)", () => {
  it("le cookie n'est jamais le jeton du lien", async () => {
    await appel();
    expect(ouvrir).toHaveBeenCalledWith("tok");
    expect(vi.mocked(setPortailCookie).mock.calls[0]?.[0]).not.toBe("tok");
    expect(fermerSessionPortail).not.toHaveBeenCalled();
  });

  it("la session précédente du navigateur est fermée, après la pose de la nouvelle", async () => {
    ancienCookie.mockResolvedValue("s.ancienne");
    await appel();
    expect(fermerSessionPortail).toHaveBeenCalledWith("s.ancienne");
    expect(vi.mocked(setPortailCookie).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(fermerSessionPortail).mock.invocationCallOrder[0] as number,
    );
  });

  it("un jeton de session dans l'adresse est refusé, même encore vivant", async () => {
    const r = await GET(new NextRequest("https://axion-ia.com/fr/portail/acces/s.abc"), {
      params: Promise.resolve({ locale: "fr", token: "s.abc" }),
    });
    expect(r.headers.get("location")).toMatch(/acces-invalide$/);
    expect(ouvrir).not.toHaveBeenCalled();
    expect(setPortailCookie).not.toHaveBeenCalled();
  });

  it("écriture de la session impossible : refus, journal sans jeton, ni cookie ni trace", async () => {
    ouvrir.mockRejectedValue(new Error("écriture refusée pour tok"));
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});

    const r = await appel();

    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toMatch(/acces-invalide$/);
    expect(setPortailCookie).not.toHaveBeenCalled();
    expect(trace).not.toHaveBeenCalled();
    expect(journal).toHaveBeenCalledOnce();
    expect(JSON.stringify(journal.mock.calls.map((c) => c.map(String)))).not.toContain("tok");
    journal.mockRestore();
  });

  it("session non ouverte (lien révoqué entre-temps) : refus, ni cookie ni trace", async () => {
    ouvrir.mockResolvedValue(null);
    const r = await appel();
    expect(r.headers.get("location")).toMatch(/acces-invalide$/);
    expect(setPortailCookie).not.toHaveBeenCalled();
    expect(trace).not.toHaveBeenCalled();
  });
});
