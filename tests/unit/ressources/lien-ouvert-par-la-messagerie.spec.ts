/**
 * Le lien de connexion à l'espace ressources, OUVERT par la messagerie : l'ouverture (GET)
 * n'écrit rien, le bouton (POST) consomme le lien une seule fois.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  utilisable: vi.fn(),
  consommer: vi.fn(),
  destinataire: { findUnique: vi.fn(), update: vi.fn() },
  cookie: vi.fn(),
  signer: vi.fn(async () => "jeton"),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { documentRecipient: h.destinataire } }));
vi.mock("@/server/ressources/magic-link", () => ({
  ressourcesMagicLinkUtilisable: h.utilisable,
  consumeRessourcesMagicLink: h.consommer,
}));
vi.mock("@/lib/formateur-session", () => ({ signFormateurSession: h.signer }));
vi.mock("@/server/ressources/cookie", () => ({ setRessourcesCookie: h.cookie }));

import { GET, POST } from "@/app/[locale]/espace-ressources/connexion/[token]/route";
import { empreinteSessionFormateur } from "@/server/qualiopi/formateurs-independants/version-session";
import { TEXTES_PAGE_CONNEXION_RESSOURCES } from "@/server/formateur/page-confirmer-connexion";
import { RESSOURCES_BASE_PATH } from "@/server/ressources/routes";

const URL_LIEN = "https://axion-ia.com/fr/espace-ressources/connexion/TOK";
const ctx = () => ({ params: Promise.resolve({ token: "TOK", locale: "fr" }) });
const envoi = (entetes: Record<string, string> = {}) =>
  POST(new NextRequest(URL_LIEN, { method: "POST", headers: entetes }), ctx());
const erreur = (r: Response) => new URL(r.headers.get("location")!).searchParams.get("erreur");

beforeEach(() => {
  vi.clearAllMocks();
  h.utilisable.mockResolvedValue(true);
  h.consommer.mockReset().mockResolvedValueOnce("r1").mockResolvedValue(null);
  h.destinataire.findUnique.mockResolvedValue({ id: "r1", actif: true });
});

describe("lien ressources — l'ouvrir ne le consomme pas", () => {
  it("deux ouvertures : la page avec son bouton, rien d'écrit", async () => {
    for (const _ of [1, 2]) {
      const r = await GET(new NextRequest(URL_LIEN), ctx());
      expect(r.status).toBe(200);
      const html = await r.text();
      expect(html).toContain(TEXTES_PAGE_CONNEXION_RESSOURCES.bouton);
      expect(html).toMatch(/<form method="post">/);
      expect(r.headers.get("cache-control")).toBe("no-store");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    }
    expect(h.consommer).not.toHaveBeenCalled();
    expect(h.cookie).not.toHaveBeenCalled();
    expect(h.destinataire.update).not.toHaveBeenCalled();
  });

  it("le bouton ouvre l'espace (303), et le lien ne sert qu'une fois", async () => {
    const premier = await envoi();
    expect(premier.status).toBe(303);
    expect(new URL(premier.headers.get("location")!).pathname).toBe(RESSOURCES_BASE_PATH);
    expect(h.cookie).toHaveBeenCalledTimes(1);

    const second = await envoi();
    expect(second.status).toBe(303);
    expect(erreur(second)).toBe("lien_invalide");
    expect(h.cookie).toHaveBeenCalledTimes(1);
  });

  it("un lien mort : le message dès l'ouverture, sans bouton", async () => {
    h.utilisable.mockResolvedValue(false);
    expect(erreur(await GET(new NextRequest(URL_LIEN), ctx()))).toBe("lien_invalide");
  });

  it("un envoi venu d'un autre site ne consomme rien", async () => {
    expect(erreur(await envoi({ "sec-fetch-site": "cross-site" }))).toBe("lien_invalide");
    expect(h.consommer).not.toHaveBeenCalled();
  });

  it("destinataire désactivé : pas de cookie", async () => {
    h.destinataire.findUnique.mockResolvedValue({ id: "r1", actif: false });
    expect(erreur(await envoi())).toBe("lien_invalide");
    expect(h.cookie).not.toHaveBeenCalled();
  });

  it("la session porte l'empreinte de l'adresse", async () => {
    h.destinataire.findUnique.mockResolvedValue({
      id: "r1",
      actif: true,
      email: "camille@exemple.test",
    });
    await envoi();
    expect(h.signer).toHaveBeenCalledWith(
      "r1",
      "ressources",
      undefined,
      undefined,
      empreinteSessionFormateur("camille@exemple.test"),
    );
  });

  it("la page parle de l'espace ressources, sans lien sortant ni script", async () => {
    const html = await (await GET(new NextRequest(URL_LIEN), ctx())).text();
    expect(html).toContain("espace ressources");
    expect(html).not.toContain("formateur");
    expect(html).not.toMatch(/<script|<a\s|https?:\/\//i);
  });
});
