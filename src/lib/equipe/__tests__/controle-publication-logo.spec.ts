// Le contrôle après mise en ligne lit la photo à l'adresse que la page sert, selon l'interrupteur du logo.
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  membres: vi.fn(),
  lignes: vi.fn(),
  creer: vi.fn(),
  logo: vi.fn(),
  options: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMember: { findMany: (...a: unknown[]) => d.membres(...a) },
    teamPageControle: {
      findMany: (...a: unknown[]) => d.lignes(...a),
      create: (...a: unknown[]) => d.creer(...a),
      update: vi.fn(),
    },
  },
}));
vi.mock("@/features/apporteurs-reseau/alerte-interne", () => ({ alerteInterne: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { logoPhoto: "equipe.logo_photo" },
  interrupteurEquipeActif: (...a: unknown[]) => d.logo(...a),
}));
vi.mock("../depuis-membre", () => ({
  ficheDepuisMembre: (_m: unknown, o?: { logoPhoto?: boolean }) => {
    d.options(o);
    return {
      fiche: {
        photo: {
          src: o?.logoPhoto
            ? "/equipe/photo/camille-lyon-f-axion-ia-abc-l2-1024.webp"
            : "/equipe/photo/camille-lyon-f-axion-ia-abc-1024.webp",
        },
      },
    };
  },
}));
vi.mock("../donnees/visibilite-google", () => ({
  visibiliteGoogle: () => ({ visible: true, raisons: [] }),
}));
vi.mock("../regles", () => ({ fichePublique: () => ({ slug: "camille-lyon" }) }));

import { controlerPagesPubliees } from "../controle-publication";

const SITE = "https://axion-ia.com";
const URL_PAGE = `${SITE}/fr/equipe/camille-lyon`;
const MAINT = new Date("2026-12-07T12:00:00.000Z");
const membre = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "camille-lyon",
  validatedAt: new Date(MAINT.getTime() - 30 * 60_000),
  apporteurReseauId: "22222222-2222-4222-8222-222222222222",
};
const page = `<html><head><link rel="canonical" href="${URL_PAGE}"/></head></html>`;
const plan = `<urlset><url><loc>${URL_PAGE}</loc></url></urlset>`;

/** Serveur factice : l'adresse avec `-l2-` répond 200 (logo allumé) ; l'ancienne forme répond 301. */
function serveur(vus: string[]) {
  return vi.fn(async (u: string | URL | Request) => {
    const url = String(u);
    vus.push(url);
    if (url.endsWith("/sitemaps/equipe.xml"))
      return new Response(plan, { status: 200, headers: { "content-type": "application/xml" } });
    if (url.includes("/equipe/photo/")) {
      return url.includes("-l2-")
        ? new Response("x", { status: 200, headers: { "content-type": "image/webp" } })
        : new Response(null, { status: 301, headers: { location: "/ailleurs" } });
    }
    return new Response(page, { status: 200, headers: { "content-type": "text/html" } });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env["NEXT_PUBLIC_SITE_URL"] = SITE;
  process.env["DATABASE_URL"] = "postgresql://reel:reel@base.exemple:5432/x";
  d.membres.mockResolvedValue([membre]);
  d.lignes.mockResolvedValue([]);
  d.creer.mockResolvedValue({});
});

describe("controlerPagesPubliees : adresse de la photo selon l'interrupteur du logo", () => {
  it("interrupteur allumé : la photo `-l2-` répond 200, photoOk vrai", async () => {
    d.logo.mockResolvedValue(true);
    const vus: string[] = [];
    const r = await controlerPagesPubliees(MAINT, {
      fetch: serveur(vus) as never,
      alerter: vi.fn() as never,
    });
    expect(d.options).toHaveBeenCalledWith({ logoPhoto: true });
    expect(vus.some((u) => u.includes("-l2-1024.webp"))).toBe(true);
    expect(r.echecs).toBe(0);
    // photoOk vrai : la ligne enregistrée est « ok » (une photo en 301 la ferait passer en « echec »).
    expect(d.creer.mock.calls[0]?.[0].data.resultat).toBe("ok");
  });

  it("interrupteur éteint : comportement d'avant (ancienne adresse, sans marqueur)", async () => {
    d.logo.mockResolvedValue(false);
    const vus: string[] = [];
    await controlerPagesPubliees(MAINT, {
      fetch: serveur(vus) as never,
      alerter: vi.fn() as never,
    });
    expect(d.options).toHaveBeenCalledWith({ logoPhoto: false });
    expect(vus.some((u) => u.includes("/equipe/photo/") && !u.includes("-l2-"))).toBe(true);
  });

  it("lecture de l'interrupteur en échec : même comportement qu'éteint", async () => {
    d.logo.mockRejectedValue(new Error("panne"));
    await controlerPagesPubliees(MAINT, { fetch: serveur([]) as never, alerter: vi.fn() as never });
    expect(d.options).toHaveBeenCalledWith({ logoPhoto: false });
  });
});
