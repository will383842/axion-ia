/**
 * « Voir son espace » → « voir en tant que » (2026-12-11) : l'URL d'entrée de la console.
 *
 * VRAIE page. Doublés : la garde de session, Prisma (un Proxy qui NOTE chaque appel), le
 * déchiffrement, la commande d'ouverture. Données FICTIVES.
 *
 * Verrouille :
 *   · refus NOMMÉ des rôles non administrateurs, AVANT toute lecture ;
 *   · 404 si l'id n'est pas un UUID, si l'apporteur n'existe pas, si l'onglet est inconnu ;
 *   · aucune écriture depuis la page (l'ouverture et sa trace passent par la commande) ;
 *   · un formulaire qui porte l'id de la BASE et le sous-chemin de l'onglet demandé ;
 *   · aucun jeton, aucun lien vers l'espace personnel dans le HTML ;
 *   · le texte dit « dossier d'essai : tout actif » ou « consultation » selon le dossier.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID_A = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const h = vi.hoisted(() => ({
  acces: null as unknown,
  fiches: {} as Record<string, Record<string, unknown>>,
  appels: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/auth/garde-page", () => ({ gardePage: async () => h.acces }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...r}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/emprunt/commandes", () => ({
  ouvrirEmpruntAction: async () => {},
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: (_t, modele: string) =>
        new Proxy(
          {},
          {
            get: (_u, methode: string) => async (a: { where?: { id?: string } }) => {
              h.appels.push(`${modele}.${methode}`);
              return modele === "apporteurReseau" && methode === "findUnique"
                ? (h.fiches[a.where?.id ?? ""] ?? null)
                : null;
            },
          },
        ),
    },
  ),
}));

import Page from "../page";

const admin = (role: string) => ({ autorise: true, role, peutEcrire: true });
const fiche = (o: Record<string, unknown> = {}) => ({
  id: ID_A,
  prenom: "Camille",
  nom: "Durand",
  email: "camille@example.test",
  siren: "123456789",
  noteInterne: null,
  ...o,
});

async function rendre(id = ID_A, onglet?: string[]): Promise<string> {
  const el = await Page({
    params: Promise.resolve({ adminPrefix: "console", id, ...(onglet ? { onglet } : {}) }),
  });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  h.acces = admin("admin");
  h.fiches = { [ID_A]: fiche() };
  h.appels = [];
});

describe("accès", () => {
  it.each(["responsable_qualite", "secretaire", "editor", "reader"])(
    "%s : refus nommé, rien n'est lu",
    async (role) => {
      h.acces = admin(role);
      const html = await rendre();
      expect(html).toContain("réservé aux administrateurs");
      expect(html).not.toContain("Camille");
      expect(h.appels).toEqual([]);
    },
  );
  it.each(["super_admin", "admin"])("%s : l'écran d'ouverture", async (role) => {
    h.acces = admin(role);
    const html = await rendre();
    expect(html).toContain("Voir l&#x27;espace de Camille Durand comme lui");
    expect(html).toContain("Ouvrir son espace");
  });
});

describe("404", () => {
  it("id non UUID : 404 sans lecture", async () => {
    await expect(rendre("pas-un-uuid")).rejects.toThrow("NEXT_NOT_FOUND");
    expect(h.appels).toEqual([]);
  });
  it("apporteur inconnu : 404", async () => {
    h.fiches = {};
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });
  it("onglet inconnu : 404", async () => {
    await expect(rendre(ID_A, ["inconnu"])).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("le formulaire d'ouverture", () => {
  it("porte l'id de la base (pas la casse de l'adresse) ; aucune écriture depuis la page", async () => {
    const html = await rendre(ID_A.toUpperCase());
    expect(html).toContain(`name="apporteurId" value="${ID_A}"`);
    expect(h.appels).toEqual(["apporteurReseau.findUnique"]);
  });
  it.each([
    [undefined, ""],
    [["supports"], "supports"],
    [["supports", "kit-reseaux"], "supports/kit-reseaux"],
    [["ma-page"], "ma-page"],
    [["mes-commissions"], "mes-commissions"],
  ] as const)("onglet %j → sous-chemin « %s »", async (onglet, attendu) => {
    const html = await rendre(ID_A, onglet ? [...onglet] : undefined);
    expect(html).toContain(`name="sousChemin" value="${attendu}"`);
  });
  it("aucun jeton, aucun lien vers l'espace personnel", async () => {
    const html = await rendre();
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).not.toMatch(/[A-Za-z0-9_-]{43}/);
  });
  it("apporteur réel : le texte annonce la consultation et « Agir comme lui »", async () => {
    const html = await rendre();
    expect(html).toContain("est bloqué");
    expect(html).toContain("Agir comme lui");
  });
  it("dossier d'essai : le texte annonce que tout est actif", async () => {
    h.fiches = { [ID_A]: fiche({ noteInterne: "ESSAI recette 12/12/2026 : essai" }) };
    expect(await rendre()).toContain("Dossier d&#x27;essai");
  });
});
