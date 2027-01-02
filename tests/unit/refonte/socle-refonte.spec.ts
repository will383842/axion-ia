import { describe, it, expect, vi, beforeEach } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const { authMock, enableMock, disableMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  enableMock: vi.fn(),
  disableMock: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: authMock }));
const { setMock } = vi.hoisted(() => ({ setMock: vi.fn() }));
vi.mock("next/headers", () => ({
  draftMode: async () => ({ isEnabled: false, enable: enableMock, disable: disableMock }),
  cookies: async () => ({ get: () => ({ value: "abc" }), set: setMock }),
}));

import { GET } from "@/app/api/refonte/apercu/route";
import { REFONTE } from "@/lib/refonte/pages";
import { ROUTES } from "@/lib/routes";
import { tousLesLiens } from "@/components/nav/v2027/nav-registre";
import type { NextRequest } from "next/server";

function requete(query: string, entetes: Record<string, string> = {}): NextRequest {
  const url = new URL(`https://axion-ia.com/api/refonte/apercu${query}`);
  return { nextUrl: url, headers: new Headers(entetes) } as unknown as NextRequest;
}

beforeEach(() => {
  authMock.mockReset();
  enableMock.mockReset();
  disableMock.mockReset();
  setMock.mockReset();
});

describe("route d'aperçu de la refonte", () => {
  it("401 sans session, aucun cookie", async () => {
    authMock.mockResolvedValue(null);
    const r = await GET(requete("?on=1"));
    expect(r.status).toBe(401);
    expect(enableMock).not.toHaveBeenCalled();
  });

  it("403 pour une navigation cross-site, aucun cookie", async () => {
    authMock.mockResolvedValue({ user: { role: "admin" } });
    const r = await GET(requete("?on=1", { "sec-fetch-site": "cross-site" }));
    expect(r.status).toBe(403);
    expect(enableMock).not.toHaveBeenCalled();
  });

  it("403 pour un rôle non admin, aucun cookie", async () => {
    authMock.mockResolvedValue({ user: { role: "editor" } });
    const r = await GET(requete("?on=1"));
    expect(r.status).toBe(403);
    expect(enableMock).not.toHaveBeenCalled();
    expect(disableMock).not.toHaveBeenCalled();
  });

  it("admin : on=1 active le brouillon, redirige vers /fr, noindex", async () => {
    authMock.mockResolvedValue({ user: { role: "admin" } });
    const r = await GET(requete("?on=1"));
    expect(enableMock).toHaveBeenCalledOnce();
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ sameSite: "lax", secure: true, httpOnly: true }),
    );
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe("/fr");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });

  it("super_admin : on=0 désactive", async () => {
    authMock.mockResolvedValue({ user: { role: "super_admin" } });
    const r = await GET(requete("?on=0"));
    expect(disableMock).toHaveBeenCalledOnce();
    expect(r.status).toBe(307);
  });

  it("paramètre absent ou inconnu : 400, rien n'est posé", async () => {
    authMock.mockResolvedValue({ user: { role: "admin" } });
    expect((await GET(requete(""))).status).toBe(400);
    expect((await GET(requete("?on=oui"))).status).toBe(400);
    expect(enableMock).not.toHaveBeenCalled();
  });
});

describe("interrupteur", () => {
  it("REFONTE : header, footer, accueil, tarifs, journee-ia, audit, prix-audit-ia, formations, formation-fiche, coaching, mise en place, sites web, contact et appel sont allumés (allumage page par page)", () => {
    const allumes = [
      "accueil",
      "tarifs",
      "catalogue",
      "journee-ia",
      "audit",
      "prix-audit-ia",
      "formations",
      "formation-fiche",
      "coaching",
      "mise-en-place",
      "mise-en-place-fonction",
      "mise-en-place-index",
      "sites-web",
      "sites-web-gabarit",
      "contact",
      "presse",
      "appel",
      "faq",
      "faq-thematique",
      "faq-fiche",
      "ai-act",
      "secteurs",
      "secteur",
      "blog",
      "blog-article",
      "glossaire",
      "glossaire-fiche",
      "ressources",
      "galerie",
      "galerie-fiche",
      "guides",
      "guide",
      "stack-ia",
      "stack-ia-outil",
      "cartographie",
      "pour-tpe",
      "pour-pme",
      "pour-associations",
      "pour-administrations",
      "pour-federations",
      "preferences-cookies",
      // Allumage lot 5 : annonces (Indeed, Le Bon Coin) et page « Retrouvez Axion-IA.com ».
      "landing-annonce",
      "retrouvez",
      "affiches",
      "espace-ressources",
      "espace-client",
      "verifier-attestation",
      "questionnaire-client",
      "desabonnement",
      "mes-donnees",
      "vivier-opposition",
      "robot",
      "appel-annuler",
      "appel-reporter",
      "legal",
      "aide",
      "aide-article",
      "plan-du-site",
      "recherche",
      "confirmation",
      "methodologie",
      "transparence",
      "corrections",
      "accessibilite",
      "sous-processeurs",
      "charte-editoriale",
      "a-propos",
      "guide-ia",
      "avis",
      "avis-charte",
      "audit-niveau",
      "audit-demande",
      "mise-en-place-brique",
      "formations-metiers",
      "interventions-demande",
      "simulateur",
      "landing-apporteurs",
      "avis-fiche",
      "avis-facette",
      "avis-deposer",
      "avis-donner",
      "avis-collaborateur",
      // Lot 3 :
      "formations-secteurs",
      "barometre",
      "comparatifs",
      "comparatif-fiche",
      "observatoire",
      "erreur",
      "cas-usage-hub",
      "cas-usage",
      "cas-concrets",
      "demande-devis",
      "podcast",
      "memo-isere",
      "visibilite-entreprise",
      "confirmation-newsletter",
      // Lot 7 :
      "diagnostic",
      "questionnaire-barometre",
      "simulateur-tunnel",
      // Lot 8 :
      "connaissances",
      "implantations",
      "actualite",
      "presse-communique",
      // Lot 9 :
      "livres",
      "livre-fiche",
      // Lot 10 :
      "blog-rubrique",
      "blog-facette",
      "porte-formateur",
      "espace-formateur",
      // Lot 11 :
      "porte-apporteur",
      // Lot 12 :
      "landing-qr",
      // Lot 13 :
      "portail",
      // Allumage lot 4 : carrières et candidatures, apporteurs, départements.
      "carrieres",
      "carriere-offre",
      "carriere-postuler",
      "candidature-spontanee",
      "carrieres-widget",
      "carrieres-widget-builder",
      "completer-candidature",
      "candidature-supprimer",
      "apporteur-dossier",
      "apporteur-commissions",
      "apporteur-video",
      "apporteur-video-merci",
      "departement",
      // Lot 6 :
      "interventions",
      "actualites",
      // Dernier allumage : régions, villes et prestations par ville.
      "region",
      "ville",
      "prestation-ville",
    ];
    expect(REFONTE.header).toBe("nouvelle");
    expect(REFONTE.footer).toBe("nouvelle");
    expect(Object.keys(REFONTE.pages).length).toBeGreaterThanOrEqual(65);
    // Les clés « ancienne » ne sont pas figées ici : elles se dérivent de pages.ts (toute clé hors liste).
    const cles = Object.keys(REFONTE.pages);
    expect(
      cles.filter(
        (c) =>
          !allumes.includes(c) && REFONTE.pages[c as keyof typeof REFONTE.pages] !== "ancienne",
      ),
    ).toEqual([]);
    expect(allumes.filter((c) => !cles.includes(c))).toEqual([]);
    for (const [cle, valeur] of Object.entries(REFONTE.pages))
      expect([cle, valeur]).toEqual([cle, allumes.includes(cle) ? "nouvelle" : "ancienne"]);
  });
});

describe("registre de navigation v2027", () => {
  const racine = resolve(__dirname, "../../..");
  /** Une page existe sur disque sous `base` (un segment dynamique `[slug]` couvre un slug inconnu : limite assumée). */
  const pageSurDisque = (base: string, h: string): boolean => {
    let dir = resolve(racine, base);
    for (const seg of h.split("/").filter(Boolean)) {
      const direct = resolve(dir, seg);
      if (existsSync(direct)) {
        dir = direct;
        continue;
      }
      const dyn = readdirSync(dir).find((n) => /^\[[^.\]]+\]$/.test(n));
      if (!dyn) return false;
      dir = resolve(dir, dyn);
    }
    return existsSync(resolve(dir, "page.tsx"));
  };

  it("chaque href mène à une page qui existe sur disque (ou à son repli)", () => {
    const manquants = tousLesLiens()
      // Une page « à créer » (champ `repli`) peut manquer tant que son repli existe.
      .map((l) => ({ h: (l.repli ?? l.href).split(/[?#]/)[0] ?? "", hors: Boolean(l.horsRoutage) }))
      .filter(({ h }) => !h.endsWith(".xml"))
      .filter(({ h, hors }) => !pageSurDisque(hors ? "src/app" : "src/app/[locale]", h))
      .map(({ h }) => h);
    expect(manquants).toEqual([]);
  });

  it("l'observatoire pointe vers ROUTES.barometre (réserve 7)", () => {
    expect(tousLesLiens().some((l) => l.href === ROUTES.barometre)).toBe(true);
  });

  it("aucun hex ni rgba en dur dans la feuille de style", () => {
    const css = readFileSync(resolve(racine, "public/refonte/nav-2027.css"), "utf8");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|%23|rgba?\(/);
    expect(css).toMatch(/:root:has\(\.nv-hd\)/);
  });
});
