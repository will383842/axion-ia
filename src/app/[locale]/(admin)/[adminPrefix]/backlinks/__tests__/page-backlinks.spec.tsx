/**
 * La page Backlinks : la copie n'est lue qu'après la garde, état vide, avertissement
 * de copie ancienne, liens externes sûrs. VRAIE page, VRAIE `gardePage` ; session et
 * lecture doublées. Données inventées.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SiteBacklinks, VueBacklinks } from "@/server/backlinks/schema";

const d = vi.hoisted(() => ({
  session: null as unknown,
  vue: null as unknown,
  lire: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
vi.mock("@/server/backlinks/vue", () => ({ lireVueBacklinks: d.lire }));

import Page, { metadata } from "../page";

async function rendre(searchParams: Record<string, string> = {}): Promise<string> {
  const el = await Page({
    params: Promise.resolve({ adminPrefix: "adm" }),
    searchParams: Promise.resolve(searchParams),
  });
  return renderToStaticMarkup(el);
}

function site(cle: string, extra: Partial<SiteBacklinks> = {}): SiteBacklinks {
  return {
    cle,
    nom: `Site ${cle}`,
    url: "https://exemple.fr/site",
    compte: "https://exemple.fr/compte",
    famille: "annuaire",
    statut: "fait",
    rang: 1,
    suivi: null,
    axes: ["marque"],
    typeLien: "dofollow",
    limites: "1 par mois",
    dernier: "2026-12-01",
    prochain: null,
    nb: { publies: 3, programmes: 2, brouillons: 0, attente: 1, aFaire: 0, aProuver: 0 },
    alertes: [],
    contenus: [
      {
        titre: "Article inventé",
        type: "article",
        etat: "publié",
        date: "2026-12-01",
        datePrevue: null,
        url: "https://exemple.fr/article",
        image: "https://exemple.fr/image-distante.png",
        axe: null,
        cite: false,
      },
    ],
    ...extra,
  };
}

function vue(sites: SiteBacklinks[], genereLe = "2026-12-24T23:30:00Z"): VueBacklinks {
  return { version: 1, genereLe, sites, articles: [] };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T06:00:00Z"));
  d.session = { user: { role: "admin" } };
  d.vue = vue([site("a")]);
  d.lire.mockReset();
  d.lire.mockImplementation(async () => d.vue);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("page Backlinks", () => {
  it("reste hors des moteurs", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  it("ne lit rien sans session", async () => {
    d.session = null;
    await expect(rendre()).rejects.toThrow("NEXT_REDIRECT /fr/adm/login");
    expect(d.lire).not.toHaveBeenCalled();
  });

  it("ne lit rien sans rôle reconnu", async () => {
    d.session = { user: { role: null } };
    const html = await rendre();
    expect(html).not.toContain("Site a");
    expect(d.lire).not.toHaveBeenCalled();
  });

  it("dit qu'aucune donnée n'est reçue", async () => {
    d.vue = null;
    const html = await rendre();
    expect(html).toContain("Aucune donnée reçue pour l’instant.");
    expect(html).toContain("La copie est envoyée par la console backlinks du PC 1.");
    expect(html).toContain('href="http://localhost:4747"');
  });

  it("affiche le site, ses nombres et la date à l'heure de Paris, sans image distante", async () => {
    const html = await rendre();
    expect(html).toContain("Mis à jour le 25 décembre 2026 à 00:30");
    expect(html).toContain("Site a");
    expect(html).toContain("3 publiés · 2 programmés · 1 en attente");
    expect(html).toContain("Article inventé");
    expect(html).toContain("<details");
    expect(html).not.toContain("image-distante");
    expect(html).not.toContain("plus de 3 jours");
  });

  it("avertit quand la copie date de plus de 3 jours", async () => {
    d.vue = vue([site("a")], "2026-12-21T06:00:00Z");
    expect(await rendre()).toContain("La copie date de plus de 3 jours.");
  });

  it("ne rend jamais un lien qui n'est pas http ou https", async () => {
    d.vue = vue([
      site("a", {
        url: "javascript:alert(1)",
        compte: "data:text/html,x",
        contenus: [{ ...site("a").contenus[0]!, url: "JavaScript:alert(2)" }],
      }),
    ]);
    const html = await rendre();
    expect(html).not.toMatch(/javascript:|data:text/i);
    expect(html).not.toContain("Ouvrir le site");
    expect(html).not.toContain("Mon compte");
  });

  it("protège tous les liens externes", async () => {
    const liens = (await rendre()).match(/<a [^>]*href="https?:[^>]*>/g) ?? [];
    expect(liens).toHaveLength(4);
    for (const lien of liens) {
      expect(lien).toContain('target="_blank"');
      expect(lien).toContain('rel="noopener noreferrer"');
    }
  });

  it("pagine par 30 en conservant les filtres", async () => {
    d.vue = vue(Array.from({ length: 31 }, (_, i) => site(`n${String(i).padStart(2, "0")}`)));
    const html = await rendre({ case: "fait", public: "marque", q: "site" });
    expect(html.match(/<details/g)).toHaveLength(30);
    expect(html).toContain("case=fait&amp;public=marque&amp;q=site&amp;page=2");
  });

  it("échappe la recherche", async () => {
    const html = await rendre({ q: '"><script>x</script>' });
    expect(html).not.toContain("<script>");
    expect(html).toContain("Aucun site ne correspond.");
  });
});
