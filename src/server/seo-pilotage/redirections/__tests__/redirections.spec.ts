import { describe, expect, it, vi } from "vitest";

import { SITE_URL } from "@/lib/seo";
import { listerRedirectionsServies } from "@/server/seo-redirections/liste";

import {
  annulerRedirection,
  CIBLE_TYPE_REDIRECTION,
  lireRedirectionsEcran,
  PLAFOND_JOUR_301,
  validerRedirection,
} from "..";

const A = "/fr/blog/ancien";
const B = "/fr/blog/nouveau";
const T = new Date("2026-12-24T10:00:00Z");
const ENV = { SEO_REDIRECTIONS_ENABLED: "true" };

interface Ligne {
  id: string;
  source: string;
  cible: string;
  etat: string;
  auteur: string;
  motif: string;
  creeLe: Date;
  annuleeLe?: Date | null;
  annuleePar?: string | null;
}
const ligne = (source: string, cible: string, o: Partial<Ligne> = {}): Ligne => ({
  id: `r-${source}`,
  source,
  cible,
  etat: "active",
  auteur: "u0",
  motif: "introuvable_404",
  creeLe: new Date("2026-12-20T10:00:00Z"),
  ...o,
});

function base(
  o: { lignes?: Ligne[]; publies?: string[]; details?: object; detecteur?: string } = {},
) {
  const lignes = o.lignes ?? [];
  const publies = o.publies ?? ["nouveau"];
  const modifications: Array<Record<string, unknown>> = [];
  const opp = {
    id: "o1",
    etat: "ouverte",
    detecteur: o.detecteur ?? "m",
    details: o.details ?? {
      action: "redirection_301",
      motif: "introuvable_404",
      chemin: A,
      cibleProposee: B,
      preuves: ["successeur connu"],
      decision: false,
    },
  };
  const prisma = {
    seoOpportunite: {
      findFirst: async (a: { where: { id: string; etat: string; detecteur: string } }) =>
        opp.id === a.where.id && opp.etat === a.where.etat && opp.detecteur === a.where.detecteur
          ? opp
          : null,
      updateMany: async (a: { where: { etat: string }; data: { etat: string } }) => {
        if (opp.etat !== a.where.etat) return { count: 0 };
        opp.etat = a.data.etat;
        return { count: 1 };
      },
    },
    seoRedirection: {
      count: async (a: { where: { creeLe: { gte: Date } } }) =>
        lignes.filter((l) => l.creeLe >= a.where.creeLe.gte).length,
      findMany: async (a: { where?: { etat?: string; OR?: unknown[] } }) =>
        lignes.filter((l) =>
          a.where?.OR
            ? [l.source, l.cible].some((x) => x === A || x === B)
            : !a.where?.etat || l.etat === a.where.etat,
        ),
      findUnique: async (a: { where: { id: string } }) =>
        lignes.find((l) => l.id === a.where.id) ?? null,
      create: async (a: { data: Partial<Ligne> }) => {
        lignes.push({ ...ligne(a.data.source!, a.data.cible!), ...a.data });
      },
      updateMany: async (a: { where: { id: string; etat: string }; data: Partial<Ligne> }) => {
        const l = lignes.find((x) => x.id === a.where.id && x.etat === a.where.etat);
        if (!l) return { count: 0 };
        Object.assign(l, a.data);
        return { count: 1 };
      },
    },
    seoModification: {
      create: async (a: { data: Record<string, unknown> }) => void modifications.push(a.data),
      updateMany: async (a: { data: object }) => {
        for (const m of modifications) Object.assign(m, a.data);
        return { count: modifications.length };
      },
      findMany: async () => modifications,
    },
    articleTranslation: {
      findMany: async (a: { where: { slug: { in: string[] } } }) =>
        publies
          .filter((s) => a.where.slug.in.includes(s))
          .map((slug) => ({ slug, article: { isNews: false, templateVariant: null } })),
    },
    $executeRaw: vi.fn(async () => 1),
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
  };
  return { prisma: prisma as never, lignes, modifications, opp };
}

const page = (chemin: string, tete = "") =>
  new Response(
    `<html><head><link rel="canonical" href="${SITE_URL}${chemin}">${tete}</head></html>`,
    { status: 200, headers: { "content-type": "text/html" } },
  );
const site = (source: () => Response, cible: () => Response = () => page(B)) =>
  vi.fn(async (u: string | URL | Request) =>
    String(u).endsWith(A) ? source() : cible(),
  ) as unknown as typeof fetch;
const introuvable = () => new Response("", { status: 404 });
const valider = (b: ReturnType<typeof base>, f = site(introuvable), env: object = ENV) =>
  validerRedirection(
    { prisma: b.prisma, env: env as never, fetchImpl: f, maintenant: () => T },
    "o1",
    "u1",
  );

describe("validerRedirection", () => {
  it("crée la 301, ferme la proposition et ouvre la mesure sur la page d'arrivée", async () => {
    const b = base();
    expect(await valider(b)).toEqual({ ok: true, source: A, cible: B });
    expect(b.lignes).toHaveLength(1);
    expect(b.lignes[0]).toMatchObject({
      source: A,
      cible: B,
      etat: "active",
      auteur: "u1",
      motif: "introuvable_404",
      creeLe: T,
    });
    expect(b.opp.etat).toBe("traitee");
    expect(b.modifications[0]).toMatchObject({
      cibleType: CIBLE_TYPE_REDIRECTION,
      url: B,
      etat: "appliquee",
      appliqueeLe: T,
      decidePar: "u1",
    });
  });

  it("éteint : aucune lecture ni écriture", async () => {
    const b = base();
    const f = site(introuvable);
    expect(await valider(b, f, {})).toEqual({ ok: false, motif: "eteint" });
    expect(f).not.toHaveBeenCalled();
    expect(b.opp.etat).toBe("ouverte");
  });

  it.each<[string, () => Response, (() => Response) | undefined, string]>([
    ["source qui répond 200", () => page(A), undefined, "source_vivante"],
    [
      "source déjà redirigée",
      () => new Response(null, { status: 301 }),
      undefined,
      "source_vivante",
    ],
    ["source en erreur 500", () => new Response("", { status: 500 }), undefined, "source_vivante"],
    [
      "source retirée exprès (410)",
      () => new Response("", { status: 410 }),
      undefined,
      "source_vivante",
    ],
    ["cible 404", introuvable, introuvable, "cible_invalide"],
    ["cible redirigée", introuvable, () => new Response(null, { status: 308 }), "cible_invalide"],
    [
      "cible noindex",
      introuvable,
      () => page(B, '<meta name="robots" content="noindex">'),
      "cible_invalide",
    ],
  ])("refuse : %s", async (_n, source, cible, motif) => {
    const b = base();
    expect(await valider(b, site(source, cible))).toEqual({ ok: false, motif });
    expect(b.lignes).toHaveLength(0);
    expect(b.opp.etat).toBe("ouverte");
  });

  it.each([
    ["externe", A, "https://ailleurs.example/x"],
    ["protocole relatif", A, "//ailleurs.example"],
    ["boucle", A, A],
    ["admin", "/fr/admin-secret/x", B],
    ["API", "/api/healthz", B],
    ["accueil", "/fr", B],
    ["cible accueil", A, "/fr"],
  ])("refuse une adresse non permise : %s", async (_n, chemin, cibleProposee) => {
    const b = base({
      details: { action: "redirection_301", motif: "introuvable_404", chemin, cibleProposee },
    });
    const f = site(introuvable);
    expect(await valider(b, f)).toEqual({ ok: false, motif: "non_permise" });
    expect(f).not.toHaveBeenCalled();
  });

  it("refuse une autre action et une proposition déjà tranchée", async () => {
    const b = base({ details: { action: "laisser_404", chemin: A } });
    expect(await valider(b)).toEqual({ ok: false, motif: "autre_action" });
    const c = base();
    c.opp.etat = "traitee";
    expect(await valider(c)).toEqual({ ok: false, motif: "introuvable" });
  });

  it.each([
    ["la cible est déjà redirigée", ligne(B, "/fr/blog/z"), "chaine"],
    ["la source est l'arrivée d'une autre", ligne("/fr/blog/z", A), "chaine"],
    ["déjà active", ligne(A, B), "deja_faite"],
    ["annulée par un humain", ligne(A, B, { etat: "annulee" }), "deja_annulee"],
  ])("refuse : %s", async (_n, l, motif) => {
    const b = base({ lignes: [l] });
    expect(await valider(b)).toEqual({ ok: false, motif });
    expect(b.lignes).toHaveLength(1);
    expect(b.opp.etat).toBe("ouverte");
  });

  it("une redirection annulée ne bloque pas une autre adresse", async () => {
    const b = base({ lignes: [ligne("/fr/blog/z", A, { etat: "annulee" })] });
    expect((await valider(b)).ok).toBe(true);
  });

  it("20 par jour au plus, annulées comprises", async () => {
    const jour = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        ligne(`/fr/blog/s${i}`, `/fr/blog/c${i}`, { creeLe: T, etat: i ? "active" : "annulee" }),
      );
    expect(PLAFOND_JOUR_301).toBe(20);
    expect(await valider(base({ lignes: jour(20) }))).toEqual({ ok: false, motif: "plafond" });
    expect((await valider(base({ lignes: jour(19) }))).ok).toBe(true);
  });

  it("refuse si la source est redevenue un article publié, ou si la cible ne l'est plus", async () => {
    expect(await valider(base({ publies: ["ancien", "nouveau"] }))).toMatchObject({ ok: false });
    expect(await valider(base({ publies: [] }))).toMatchObject({ ok: false });
  });
});

describe("annulerRedirection", () => {
  it("change l'état, garde la ligne et ferme la mesure", async () => {
    const b = base();
    await valider(b);
    const id = b.lignes[0]!.id;
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toBe(A);
    expect(b.lignes[0]).toMatchObject({ etat: "annulee", annuleePar: "u2", annuleeLe: T });
    expect(b.modifications[0]).toMatchObject({ etat: "annulee", annulePar: "u2" });
    expect(await annulerRedirection(b.prisma, id, "u2", T)).toBeNull();
    expect(await listerRedirectionsServies(b.prisma)).toEqual([]);
  });
});

describe("listerRedirectionsServies", () => {
  it("actives seulement ; jamais une source publiée, une cible dépubliée ni une chaîne", async () => {
    const b = base({
      lignes: [
        ligne(A, B),
        ligne("/fr/blog/revenu", B),
        ligne("/fr/blog/x", "/fr/blog/depublie"),
        ligne("/fr/blog/y", B, { etat: "annulee" }),
      ],
      publies: ["nouveau", "revenu"],
    });
    expect(await listerRedirectionsServies(b.prisma)).toEqual([{ source: A, cible: B }]);
  });
});

describe("lireRedirectionsEcran", () => {
  it("rend les actives avec leur mesure", async () => {
    const b = base();
    await valider(b);
    b.modifications[0]!["mesureApres"] = { verificateur: { etat: "provisoire", jour: 14 } };
    expect(await lireRedirectionsEcran(b.prisma)).toEqual([
      expect.objectContaining({
        source: A,
        cible: B,
        creeLe: "2026-12-24",
        mesure: { etat: "provisoire", jour: 14 },
      }),
    ]);
  });
});
