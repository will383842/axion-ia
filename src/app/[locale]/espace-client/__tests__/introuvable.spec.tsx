/**
 * Espace client : une prestation ou une pièce introuvable reste dans l'espace, avec le vrai 404, sans rien
 * nommer. Fermé ou sans session, rien ne change.
 */
import { NextRequest } from "next/server";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  etat: vi.fn(),
  session: vi.fn(),
  servir: vi.fn(),
  cookie: undefined as string | undefined,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (d.cookie === undefined ? undefined : { value: d.cookie }) }),
}));
vi.mock("@/server/espace-client/interrupteur", () => ({ lireInterrupteur: d.etat }));
vi.mock("@/server/espace-client/acces/session", () => ({ lireSession: d.session }));
vi.mock("@/server/espace-client/pieces/servir", () => ({ servirPiece: d.servir }));

import { GET } from "../pieces/[genre]/[id]/route";
import Gabarit from "../prestations/[cle]/layout";
import Introuvable from "../prestations/[cle]/not-found";

const JETON = "j".repeat(43);
const params = (locale = "fr") => Promise.resolve({ locale });
const piece = (id = "00000000-0000-4000-8000-000000000001", cookie = JETON) =>
  GET(
    new NextRequest(`https://exemple.invalid/fr/espace-client/pieces/document/${id}`, {
      headers: { cookie: `__Secure-espace_client_session=${cookie}` },
    }),
    { params: Promise.resolve({ locale: "fr", genre: "document", id }) },
  );

beforeEach(() => {
  d.cookie = JETON;
  d.etat.mockReset().mockResolvedValue("ouvert");
  d.session.mockReset().mockResolvedValue({ membreId: "m", clientId: "c", role: "responsable" });
  d.servir.mockReset().mockResolvedValue({ etat: "introuvable" });
});

describe("prestation introuvable", () => {
  it("la page de l'espace : un bouton de retour, rien de nommé", () => {
    const h = renderToStaticMarkup(<Introuvable />);
    expect(h).toContain("Page introuvable");
    expect(h).toContain('href="/fr/espace-client"');
    expect(h).toContain("Revenir à l’accueil de l’espace");
    expect(h).toContain("Espace client");
    expect(h).not.toContain("Entreprise");
  });

  it("espace fermé ou hors du français : le 404 est levé AU-DESSUS de cette page, comme avant", async () => {
    await expect(Gabarit({ params: params("en"), children: null })).rejects.toThrow("404");
    d.etat.mockResolvedValue("eteint");
    await expect(Gabarit({ params: params(), children: null })).rejects.toThrow("404");
    d.etat.mockResolvedValue("illisible");
    d.cookie = undefined;
    await expect(Gabarit({ params: params(), children: null })).rejects.toThrow("404");
  });

  it("espace ouvert : le gabarit laisse passer la page, sans lire la session", async () => {
    await expect(Gabarit({ params: params(), children: "page" })).resolves.toBe("page");
    expect(d.session).not.toHaveBeenCalled();
  });
});

describe("pièce introuvable", () => {
  it("404 aux couleurs de l'espace, avec le bouton de retour", async () => {
    const r = await piece();
    expect(r.status).toBe(404);
    expect(r.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    const h = await r.text();
    expect(h).toContain('lang="fr"');
    expect(h).toContain("Page introuvable");
    expect(h).toContain('href="/fr/espace-client"');
  });

  it("lisible sous l'en-tête des pièces : ni feuille, ni image, ni formulaire, ni script", async () => {
    const h = await (await piece()).text();
    expect(h).not.toMatch(/<style|style=|<link|<img|<form|<script/);
    expect(h).toContain('bgcolor="#b23f16"'); // hex-ok: couleur de la charte attendue dans le HTML fixe
  });

  it("strictement la même, quelle que soit la pièce demandée", async () => {
    const a = await (await piece()).text();
    const autre = "00000000-0000-4000-8000-000000000999";
    const b = await (await piece(autre)).text();
    expect(b).toBe(a);
    expect(a).not.toContain(autre);
    expect(a).not.toContain(JETON);
  });

  it("espace éteint : toujours le 404 en texte brut", async () => {
    d.etat.mockResolvedValue("eteint");
    const r = await piece();
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("not found");
  });
});
