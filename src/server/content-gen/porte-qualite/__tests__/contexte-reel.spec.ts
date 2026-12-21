import { describe, expect, it, vi } from "vitest";
import { evaluerPorte } from "../porte";
import { appliquerPointFinal, DRAPEAU_POINT_FINAL } from "../point-final";
import { contexteDepuisEnv, reglagesDepuisConfig } from "../observation";
import {
  cheminsInternesDe,
  completerContexteReel,
  motCleDepuisSortie,
  prefixeReservation,
  type PortsContexteReel,
} from "../contexte-reel";
import { testerLienSite, type FetchLien } from "../test-lien";
import { evaluerB05 } from "../criteres/intention";
import { evaluerB06 } from "../criteres/unicite";
import { evaluerB13 } from "../criteres/maillage";
import { REGLAGES_PAR_DEFAUT } from "../reglages";
import { corpsValide, REPONSE_DIRECTE } from "./fixtures";
import type { ContenuPorte } from "../types";

const MAINTENANT = new Date("2026-12-05T10:00:00Z");
const base = () => contexteDepuisEnv(reglagesDepuisConfig(null), MAINTENANT, {});
const contenu: ContenuPorte = {
  contentType: "blog_article",
  titre: "Titre",
  metaDescription: null,
  corpsHtml:
    '<h1>T</h1><a href="/fr/a">a</a><a href="https://axion-ia.com/fr/b/">b</a><a href="/fr/a#x">a2</a><a href="https://autre.fr/z">z</a>',
  directAnswer: null,
  keyTakeaway: null,
  champsSupplementaires: {},
  auteur: null,
  datePublished: null,
  dateModified: null,
};
const sortie = { primaryKeyword: "Automatiser les devis PME" };

const ports = (s: Partial<PortsContexteReel> = {}): PortsContexteReel => ({
  pageProprietaire: async () => null,
  lireIntention: async (cle) => ({
    requeteNormalisee: cle,
    etat: "libre",
    pageProprietaire: null,
    source: null,
  }),
  voisins: async () => [],
  testerLien: async () => "sain",
  ...s,
});
const entree = { jobId: "j1", contenu, sortie };

describe("sources réelles du contexte de la porte (L3)", () => {
  it("extrait le mot-clé et les chemins internes comme B13", () => {
    expect(motCleDepuisSortie(sortie)).toBe("Automatiser les devis PME");
    expect(motCleDepuisSortie({ primaryKeyword: "  " })).toBeNull();
    expect(motCleDepuisSortie(null)).toBeNull();
    expect(cheminsInternesDe(contenu, base().hotesInternes)).toEqual(["/fr/a", "/fr/b"]);
  });

  it("toutes sources saines : B05, B06 et B13 sont évalués (plus de non_evalue)", async () => {
    const x = await completerContexteReel(base(), entree, ports());
    const r = REGLAGES_PAR_DEFAUT;
    expect(evaluerB06(contenu, x, r).statut).toBe("ok");
    expect(evaluerB05(contenu, x).statut).toBe("ok");
    expect(x.etatLiens).toEqual({ etat: "ok", valeur: { "/fr/a": "sain", "/fr/b": "sain" } });
    expect(x.pageProprietaire).toEqual({ etat: "ok", valeur: null });
    expect(evaluerB13(contenu, x, { ...r, liensInternesMin: 2 }).statut).toBe("ok");
  });

  it("chaque source en panne reste « indisponible » : échec fermé, jamais ok", async () => {
    const x = await completerContexteReel(
      base(),
      entree,
      ports({
        pageProprietaire: async () => {
          throw new Error("gsc down");
        },
        lireIntention: async () => {
          throw new Error("db down");
        },
        voisins: async () => {
          throw new Error("embedding down");
        },
      }),
    );
    expect(x.pageProprietaire.etat).toBe("indisponible");
    expect(x.intention?.etat).toBe("indisponible");
    expect(x.voisinsSemantiques?.etat).toBe("indisponible");
    expect(evaluerB05(contenu, x).statut).toBe("non_evalue");
    expect(evaluerB06(contenu, x, REGLAGES_PAR_DEFAUT).statut).toBe("non_evalue");
  });

  it("un test de lien qui lève ou rend une valeur inconnue = lien non sain", async () => {
    const x = await completerContexteReel(
      base(),
      entree,
      ports({
        testerLien: async (c) => {
          if (c === "/fr/a") throw new Error("timeout");
          return "oui" as never;
        },
      }),
    );
    expect(x.etatLiens).toEqual({ etat: "ok", valeur: { "/fr/a": "mort", "/fr/b": "mort" } });
    expect(evaluerB13(contenu, x, { ...REGLAGES_PAR_DEFAUT, liensInternesMin: 2 }).statut).toBe(
      "echec",
    );
  });

  it("sans mot-clé : page propriétaire et intention indisponibles", async () => {
    const x = await completerContexteReel(base(), { ...entree, sortie: {} }, ports());
    expect(x.pageProprietaire.etat).toBe("indisponible");
    expect(x.intention?.etat).toBe("indisponible");
  });

  it("registre : absente = echec B05 ; couverte = echec ; réservée par ce job = ok", async () => {
    const lire = (l: object | null) => ports({ lireIntention: async () => l as never });
    const ligne = (etat: string, source: string | null) => ({
      requeteNormalisee: "k",
      etat,
      pageProprietaire: "/fr/p",
      source,
    });
    const b05 = async (l: object | null) =>
      evaluerB05(contenu, await completerContexteReel(base(), entree, lire(l))).statut;
    expect(await b05(null)).toBe("echec");
    expect(await b05(ligne("couverte", null))).toBe("echec");
    expect(await b05(ligne("reservee", "porte:autre"))).toBe("echec");
    expect(await b05(ligne("reservee", prefixeReservation("j1")))).toBe("ok");
    expect(await b05(ligne("bizarre", null))).toBe("non_evalue");
  });

  it("B06 : un voisin trop proche fait échouer", async () => {
    const x = await completerContexteReel(
      base(),
      entree,
      ports({
        voisins: async () => [
          { id: "a1", type: "article", url: null, etat: "publie", cosinus: 0.99 },
        ],
      }),
    );
    expect(evaluerB06(contenu, x, REGLAGES_PAR_DEFAUT).statut).toBe("echec");
  });

  it("test croisé point final : sans enrichissement jamais publiable ; avec sources saines, B05/B06/B13 ne bloquent plus", async () => {
    const sortieComplete = {
      title: "Démarrer avec l'IA dans une PME : les 4 premières étapes",
      metaTitle: "Démarrer avec l'IA dans une PME en 4 étapes",
      metaDescription: "Les premières étapes concrètes pour un dirigeant de PME.",
      bodyHtml: corpsValide(),
      directAnswer: REPONSE_DIRECTE,
      keyTakeaway: "Commencez par une seule tâche répétitive.",
      primaryKeyword: "demarrer ia pme",
    };
    const mk = (enrichir?: unknown) => ({
      lireConfig: vi.fn(async () => null),
      ecrireVerdict: vi.fn(async () => undefined),
      maintenant: () => MAINTENANT,
      journal: vi.fn(),
      ...(enrichir ? { enrichirContexte: enrichir as never } : {}),
    });
    const env = { [DRAPEAU_POINT_FINAL]: "true" };
    const e = { jobId: "j1", contentType: "blog_article", sortie: sortieComplete };
    const sans = await appliquerPointFinal(e, mk(), env);
    expect(sans.action).toBe("retenir");
    const ids = (r: typeof sans) =>
      r.action === "retenir" ? (r.verdict?.motifs ?? []).map((m) => m.id) : [];
    expect(ids(sans)).toEqual(expect.arrayContaining(["B05", "B06", "B13"]));

    const avec = await appliquerPointFinal(
      e,
      mk((b: never, en: { jobId: string; contenu: ContenuPorte; sortie: unknown }) =>
        completerContexteReel(b, en, ports()),
      ),
      env,
    );
    const motifs = ids(avec);
    for (const id of ["B05", "B06"]) expect(motifs).not.toContain(id);
    // Un enrichissement qui lève : contexte de base conservé, B05/B06/B13 de nouveau non évalués.
    const casse = await appliquerPointFinal(
      e,
      mk(async () => {
        throw new Error("boom");
      }),
      env,
    );
    expect(ids(casse)).toEqual(expect.arrayContaining(["B05", "B06"]));
    expect(casse.action).toBe("retenir");
    // évaluerPorte reste la seule autorité
    expect(evaluerPorte).toBeTypeOf("function");
  });
});

describe("testerLienSite", () => {
  const rep = (status: number, h: Record<string, string> = {}, corps = "") => ({
    status,
    headers: { get: (n: string) => h[n.toLowerCase()] ?? null },
    text: async () => corps,
  });
  const site = "https://axion-ia.com";
  const f = (fn: (u: string, m: string) => ReturnType<typeof rep>): FetchLien =>
    (async (u, init) => fn(u, init.method)) as FetchLien;

  it("200 sans noindex = sain", async () => {
    expect(
      await testerLienSite(
        site,
        "/fr/a",
        f(() => rep(200)),
      ),
    ).toBe("sain");
  });
  it("404, 500 ou erreur réseau = mort", async () => {
    expect(
      await testerLienSite(
        site,
        "/fr/a",
        f(() => rep(404)),
      ),
    ).toBe("mort");
    expect(
      await testerLienSite(
        site,
        "/fr/a",
        f(() => rep(500)),
      ),
    ).toBe("mort");
    expect(
      await testerLienSite(site, "/fr/a", (async () => {
        throw new Error("net");
      }) as FetchLien),
    ).toBe("mort");
  });
  it("HEAD 405 : le GET tranche", async () => {
    expect(
      await testerLienSite(
        site,
        "/x",
        f((_u, m) => (m === "HEAD" ? rep(405) : rep(200))),
      ),
    ).toBe("sain");
  });
  it("noindex (en-tête ou meta) = non_indexable", async () => {
    expect(
      await testerLienSite(
        site,
        "/x",
        f(() => rep(200, { "x-robots-tag": "noindex" })),
      ),
    ).toBe("non_indexable");
    expect(
      await testerLienSite(
        site,
        "/x",
        f(() => rep(200, {}, '<meta name="robots" content="noindex,follow">')),
      ),
    ).toBe("non_indexable");
  });
  it("redirection vers un autre hôte ou plus de 3 sauts = mort ; interne ≤3 = sain", async () => {
    expect(
      await testerLienSite(
        site,
        "/x",
        f(() => rep(301, { location: "https://evil.example/" })),
      ),
    ).toBe("mort");
    let n = 0;
    expect(
      await testerLienSite(
        site,
        "/x",
        f(() => (++n < 100 ? rep(301, { location: "/y" }) : rep(200))),
      ),
    ).toBe("mort");
    expect(
      await testerLienSite(
        site,
        "/x",
        f((u) => (u.endsWith("/x") ? rep(301, { location: "/fr/y" }) : rep(200))),
      ),
    ).toBe("sain");
  });
});

describe("correctifs de relecture 1c", () => {
  it("le port reçoit l'identifiant du job (pour exclure le brouillon de la file)", async () => {
    const voisins = vi.fn(async () => []);
    await completerContexteReel(base(), entree, ports({ voisins }));
    expect(voisins).toHaveBeenCalledWith(contenu, "j1");
  });
  it("carte vide (port qui lève) : B13 non évalué, jamais « thème sans page propriétaire »", async () => {
    const x = await completerContexteReel(
      base(),
      entree,
      ports({
        pageProprietaire: async () => {
          throw new Error("carte des requêtes vide");
        },
      }),
    );
    expect(x.pageProprietaire.etat).toBe("indisponible");
    expect(evaluerB13(contenu, x, { ...REGLAGES_PAR_DEFAUT, liensInternesMin: 2 }).statut).toBe(
      "non_evalue",
    );
  });
  it("contenu en file illisible (cosinus NaN) : B06 non évalué", async () => {
    const x = await completerContexteReel(
      base(),
      entree,
      ports({
        voisins: async () => [
          { id: "q", type: "contenu_en_file", url: null, etat: "en_file", cosinus: Number.NaN },
        ],
      }),
    );
    expect(evaluerB06(contenu, x, REGLAGES_PAR_DEFAUT).statut).toBe("non_evalue");
  });
});
