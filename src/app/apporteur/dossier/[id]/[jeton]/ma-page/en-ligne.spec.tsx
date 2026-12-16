// « Ma page web » v2, état en ligne : adresse publique, QR code fabriqué par le serveur, deux gestes.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  vueV2: {} as Record<string, unknown>,
  toString: vi.fn(async (_a: string, _o: unknown) => "<svg xmlns='http://www.w3.org/2000/svg'/>"),
  toDataURL: vi.fn(async (_a: string, _o: unknown) => "data:image/png;base64,AAAA"),
}));

vi.mock("server-only", () => ({}));
vi.mock("qrcode", () => ({ default: { toString: h.toString, toDataURL: h.toDataURL } }));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: ID,
    prenom: "Marie",
    nom: "Dupont",
    statut: "signe",
    restreint: undefined,
    pieces: [],
  })),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => true),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => ({ eligible: true })),
  lireVuePageEquipeV2: vi.fn(async () => h.vueV2),
}));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({
  lecteurPagesExemple: () => ({ slugs: async () => [], estPublie: async () => true }),
}));
vi.mock("./actions", () => ({ demanderMaPageAction: vi.fn() }));
vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import { SITE_URL } from "@/lib/site-url";

import MaPageApporteur from "./page";

const ADRESSE = `${SITE_URL}/fr/equipe/marie-lyon`;

async function rendre(): Promise<string> {
  const el = await MaPageApporteur({
    params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  vi.clearAllMocks();
  h.vueV2 = {
    eligible: true,
    etat: "en_ligne",
    slug: "marie-lyon",
    aUnePhoto: true,
    motifPhoto: null,
    prenom: "Marie",
    brouillon: null,
  };
});

describe("Ma page, en ligne", () => {
  it("(a) l'adresse publique en lien et le QR code sont présents", async () => {
    const html = await rendre();
    expect(html).toContain("Votre page web est en ligne.");
    expect(html).toContain(`href="${ADRESSE}"`);
    expect(html).toContain('alt="QR code de votre page"');
    expect(html).toContain('width="200" height="200"');
    expect(html).toContain('download="ma-page-axion-ia-qr.svg"');
    expect(html).toContain('download="ma-page-axion-ia-qr.png"');
    expect(html).toContain("Télécharger le QR code (SVG)");
    expect(html).toContain("Télécharger le QR code (image PNG)");
    expect(html).toContain(
      "Ce QR code mène directement à votre page. Il ne compte rien et ne suit personne.",
    );
  });

  it("(b) le QR code est fabriqué à partir de l'adresse publique, rien d'autre", async () => {
    await rendre();
    expect(h.toString).toHaveBeenCalledWith(ADRESSE, {
      type: "svg",
      margin: 1,
      errorCorrectionLevel: "M",
    });
    expect(h.toDataURL).toHaveBeenCalledWith(ADRESSE, { width: 600, margin: 2 });
  });

  it("(c) aucune adresse de QR suivi ni paramètre utm", async () => {
    const html = await rendre();
    expect(html).not.toMatch(/\/qr\//);
    expect(html).not.toMatch(/utm_/);
    expect(h.toString.mock.calls[0]?.[0]).not.toMatch(/qr\/|utm|\?/);
  });

  it("(d) les liens « Signaler une correction » et « Retirer ma page web »", async () => {
    const html = await rendre();
    const base = `/apporteur/dossier/${ID}/jeton-valide`;
    expect(html).toContain(`href="${base}/aide?sujet=page"`);
    expect(html).toContain("Signaler une correction");
    expect(html).toContain(`href="${base}/ma-page/retirer"`);
    expect(html).toContain("Retirer ma page web");
  });

  it("l'onglet « Ma page web » est l'onglet actif du cadre", async () => {
    const html = await rendre();
    expect(html).toMatch(/aria-current="page"[^>]*>[^<]*(<[^>]+>)*[^<]*Ma page/);
  });
});
