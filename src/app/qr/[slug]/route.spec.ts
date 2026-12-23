// @vitest-environment node
/**
 * Route `/qr/<slug>` après l'allumage de `landing-qr` (lot 12) : un QR inconnu ou inactif reste un 404 jamais mis en
 * cache, habillé en 2027 et `noindex` ; un QR actif redirige comme avant (302, adresse et paramètres intacts, un scan
 * compté). La vraie clé du registre est lue : aucun faux interrupteur, sauf pour le retour à l'ancienne page.
 */
import { existsSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, update } = vi.hoisted(() => ({ findUnique: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { qrLink: { findUnique, update } } }));

import { GET } from "./route";

const DESTINATION =
  "https://axion-ia.com/fr/journee-ia?utm_source=affiche&utm_medium=qr&utm_campaign=salon%202027#programme";

const demander = (slug: string, get: typeof GET = GET): Promise<Response> =>
  get(new Request(`https://axion-ia.com/qr/${slug}`), { params: Promise.resolve({ slug }) });

beforeEach(() => {
  findUnique.mockReset();
  update.mockReset().mockResolvedValue({});
});

describe("QR inconnu ou inactif", () => {
  const cas = [
    ["inconnu", null],
    ["inactif", { id: "qr-1", destinationUrl: DESTINATION, active: false }],
  ] as const;

  it.each(cas)("%s : 404, page 2027, noindex, jamais en cache, aucun scan", async (_nom, lien) => {
    findUnique.mockResolvedValue(lien);
    const r = await demander("affiche-1");
    expect(r.status).toBe(404);
    expect(r.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("location")).toBeNull();
    const html = await r.text();
    expect(html).toContain('data-refonte="2027" data-page="landing-qr"');
    expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('href="/fr"');
    expect(html).not.toContain("utm_source");
    expect(update).not.toHaveBeenCalled();
  });

  it("le logo officiel de l'en-tête, en haut de page, mène à l'accueil et porte un texte alternatif", async () => {
    findUnique.mockResolvedValue(null);
    const html = await (await demander("affiche-1")).text();
    expect(html).toMatch(
      /<header class="lp-tete">.*?<a class="lp-logo" href="\/fr"><img src="\/images\/axion-ia-logo-vectoriel-couleur\.svg" alt="Axion-IA\.com, accueil" width="104" height="44"\/><\/a>.*?<\/header><main>/,
    );
    expect(existsSync("public/images/axion-ia-logo-vectoriel-couleur.svg")).toBe(true);
    const { PageQrInactif } = await import("./_v2027/PageQrInactif");
    const { renderToStaticMarkup } = await import("react-dom/server");
    expect(renderToStaticMarkup(PageQrInactif())).toContain(
      '<a class="lp-logo" href="/fr"><img src="/images/axion-ia-logo-vectoriel-couleur.svg" alt="Axion-IA.com, accueil" width="104" height="44"/></a>',
    );
  });
});

describe("QR actif : redirection inchangée", () => {
  beforeEach(() =>
    findUnique.mockResolvedValue({ id: "qr-1", destinationUrl: DESTINATION, active: true }),
  );

  it("302 vers l'adresse exacte (paramètres de suivi et ancre compris), un seul scan compté", async () => {
    const r = await demander("affiche-1");
    expect(findUnique).toHaveBeenCalledWith({
      where: { slug: "affiche-1" },
      select: { id: true, destinationUrl: true, active: true },
    });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(DESTINATION);
    expect(await r.text()).toBe("");
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: "qr-1" },
      data: { scanCount: { increment: 1 }, lastScanAt: expect.any(Date) },
    });
  });

  it("le comptage qui échoue ne casse pas la redirection", async () => {
    update.mockRejectedValue(new Error("base indisponible"));
    const r = await demander("affiche-1");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(DESTINATION);
  });
});

describe("retour en arrière (clé remise à « ancienne »)", () => {
  afterEach(() => {
    vi.doUnmock("@/lib/refonte/choix");
    vi.resetModules();
  });

  it("le texte d'origine revient, même statut 404 et même cache", async () => {
    vi.resetModules();
    vi.doMock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
    const { GET: ancienne } = await import("./route");
    findUnique.mockResolvedValue(null);
    const r = await demander("affiche-1", ancienne);
    expect(r.status).toBe(404);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(await r.text()).toBe("QR code introuvable ou désactivé.");
  });
});
