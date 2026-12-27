/** Lecture de l'annuaire : CRM, base et mémoire simulés, données inventées. */
// @vitest-environment node
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "signe",
  lectures: vi.fn(),
  calcul: vi.fn(async (..._a: unknown[]) => "disponible" as string),
  zsets: new Map<string, Map<string, number>>(),
  panneMemoire: false,
  debit: { allowed: true, panne: false },
}));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async (...a: unknown[]) => {
        h.lectures(...a);
        return { statut: h.statut };
      },
    },
  },
}));
vi.mock("../../verifier-disponibilite", () => ({
  DUREE_REPONSE_MS: 0,
  aDureeFixe: (_: number, f: () => unknown) => f(),
  verifierDisponibilite: h.calcul,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => h.debit }));
vi.mock("@/lib/redis", () => {
  const ensemble = (cle: string) => {
    if (!h.zsets.has(cle)) h.zsets.set(cle, new Map());
    return h.zsets.get(cle)!;
  };
  const retirer = (cle: string, membres: string[]) =>
    h.zsets.set(cle, new Map([...ensemble(cle)].filter(([m]) => !membres.includes(m))));
  return {
    redis: {
      zrem: async (cle: string, ...m: string[]) => retirer(cle, m),
      pipeline: () => {
        const ops: (() => unknown)[] = [];
        return {
          zremrangebyscore: (c: string, _: number, max: number) =>
            ops.push(() =>
              retirer(
                c,
                [...ensemble(c)].filter(([, s]) => s <= max).map(([m]) => m),
              ),
            ),
          zadd: (c: string, _nx: string, t: number, m: string) =>
            ops.push(() => (ensemble(c).has(m) ? 0 : (ensemble(c).set(m, t), 1))),
          zcard: (c: string) => ops.push(() => ensemble(c).size),
          pexpire: () => ops.push(() => 1),
          exec: async () => {
            if (h.panneMemoire) throw new Error("coupé");
            return ops.map((op) => [null, op()]);
          },
        };
      },
    },
  };
});

import { CHEMIN_FICHE, CHEMIN_RECHERCHE, configAnnuaire, corpsRecherche } from "../format";
import {
  lireFicheEntreprise,
  MEMOIRE_MS,
  rechercherEntreprises,
  viderMemoireAnnuaire,
} from "../lecture";
import { compterFiches, PLAFOND_FICHES_PAR_JOUR } from "../plafonds";

const contrat = JSON.parse(
  readFileSync(path.resolve("docs/contrats/espace-apporteur-v1.json"), "utf8"),
) as { exemples: { titre: string; corps: Record<string, unknown> }[] };
const exemple = (titre: string) => contrat.exemples.find((e) => e.titre === titre)!.corps;
const RESULTAT = exemple("Résultat");
const FICHE = exemple("Fiche");
// SIRET fictif à clé juste, pour la demande de fiche.
const SIRET = "12345678200010";

const SECRET = "secret-d-essai-".repeat(3);
const demande = { departements: ["38"] };
const repondre = (statut: number, corps?: unknown) =>
  vi.fn(async (..._a: unknown[]) =>
    corps === undefined
      ? new Response("", { status: statut })
      : new Response(JSON.stringify(corps), { status: statut }),
  );
let crm = repondre(200, RESULTAT);

beforeEach(() => {
  h.statut = "signe";
  h.panneMemoire = false;
  h.debit = { allowed: true, panne: false };
  h.zsets.clear();
  h.lectures.mockClear();
  h.calcul.mockReset().mockResolvedValue("disponible");
  viderMemoireAnnuaire();
  vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", "true");
  vi.stubEnv("CRM_ESPACE_URL", "https://crm.example");
  vi.stubEnv("CRM_ESPACE_KID", "essai-1");
  vi.stubEnv("CRM_ESPACE_SECRET", SECRET);
  crm = repondre(200, RESULTAT);
  vi.stubGlobal("fetch", (...a: unknown[]) => crm(...a));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("éteint", () => {
  it.each([undefined, "", "1", "TRUE"])("valeur %j : aucune lecture", async (v) => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_ENABLED", v);
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "eteint" });
    expect(await lireFicheEntreprise("a", SIRET)).toEqual({ etat: "eteint" });
    expect(h.lectures).not.toHaveBeenCalled();
    expect(crm).not.toHaveBeenCalled();
    expect(h.zsets.size).toBe(0);
  });
});

describe("canal signé", () => {
  it("POST signé selon le contrat, sans apporteur ni critère dans l'adresse", async () => {
    await rechercherEntreprises("apporteur-a", demande);
    const [url, init] = crm.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe(`https://crm.example${CHEMIN_RECHERCHE}`);
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    const e = init.headers as Record<string, string>;
    const attendu = createHmac("sha256", SECRET)
      .update(
        `${e["X-Espace-Timestamp"]}.POST ${CHEMIN_RECHERCHE}.${e["X-Espace-Nonce"]}.${String(init.body)}`,
      )
      .digest("hex");
    expect(e["X-Espace-Signature"]).toBe(attendu);
    expect(e["X-Espace-Kid"]).toBe("essai-1");
    expect(String(init.body)).not.toContain("apporteur-a");
  });

  it.each([
    ["CRM_ESPACE_URL", "http://crm.example"],
    ["CRM_ESPACE_URL", "https://crm.example/autre"],
    ["CRM_ESPACE_URL", "https://u:p@crm.example"],
    ["CRM_ESPACE_KID", "Mauvais Kid"],
    ["CRM_ESPACE_SECRET", "court"],
    ["CRM_RESEAU_SECRET", SECRET],
  ])("réglage refusé (%s) : aucun appel", async (nom, valeur) => {
    vi.stubEnv(nom, valeur);
    expect(configAnnuaire()).toBeNull();
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
    expect(crm).not.toHaveBeenCalled();
  });
});

describe("demande", () => {
  it("sans critère : rien n'est envoyé", async () => {
    expect(await rechercherEntreprises("a", { departementReference: "38", texte: "ab" })).toEqual({
      etat: "critere_requis",
    });
    expect(crm).not.toHaveBeenCalled();
  });

  it.each([
    { departements: ["999"] },
    { departements: ["38"], page: 26 },
    { texte: "x".repeat(81) },
    { secteurs: ["A B"] },
  ])("hors bornes %j", (d) => {
    expect(corpsRecherche(d)).toEqual({ ok: false, motif: "demande_invalide" });
  });
});

describe("réponse", () => {
  it("champs du contrat seulement, disponibilité calculée par le site, aucun total", async () => {
    crm = repondre(200, {
      ...RESULTAT,
      entreprises: (RESULTAT.entreprises as object[]).map((e) => ({ ...e, dirigeant: "X" })),
    });
    const r = await rechercherEntreprises("a", demande);
    if (r.etat !== "ok") throw new Error(r.etat);
    expect(r.entreprises.map((e) => e.disponibilite)).toEqual(["disponible", null]);
    expect(h.calcul.mock.calls).toEqual([["a", "10000000900017"]]);
    expect(JSON.stringify(r)).not.toMatch(/dirigeant|total/);
    expect(r.suite).toBe(false);
  });

  it("une adresse de site non http n'est jamais rendue", async () => {
    crm = repondre(200, { ...FICHE, siren: "123456782", siret: SIRET, site_web: "javascript:x" });
    const r = await lireFicheEntreprise("a", SIRET);
    expect(r.etat === "ok" && r.fiche.siteWeb).toBe(null);
    expect(crm.mock.calls[0]![0]).toBe(`https://crm.example${CHEMIN_FICHE}`);
  });

  it("fiche d'une autre entreprise que celle demandée : refusée", async () => {
    crm = repondre(200, FICHE);
    expect(await lireFicheEntreprise("a", SIRET)).toEqual({ etat: "indisponible" });
  });

  it("404 sur une fiche : introuvable ; sur la recherche : indisponible", async () => {
    crm = repondre(404);
    expect(await lireFicheEntreprise("a", SIRET)).toEqual({ etat: "introuvable" });
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
  });

  it.each([
    ["panne", repondre(503, { erreur: "indisponible" })],
    ["débit", repondre(429, { erreur: "debit_depasse" })],
    ["hors contrat", repondre(200, { version: "v2" })],
    ["trop lourd", repondre(200, "x".repeat(70_000))],
    ["muet", vi.fn(async () => Promise.reject(new DOMException("t", "TimeoutError")))],
  ])("CRM %s : le même message neutre", async (_, faux) => {
    crm = faux as typeof crm;
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
    expect(h.zsets.size).toBe(0);
  });

  it("disponibilité illisible : rien n'est montré", async () => {
    h.calcul.mockRejectedValue(new Error("base"));
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
  });

  it("dossier non signé : aucun appel au CRM", async () => {
    h.statut = "resilie";
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
    expect(crm).not.toHaveBeenCalled();
  });
});

describe("mémoire de 10 minutes", () => {
  it("un seul appel, la disponibilité recalculée pour chaque apporteur ; expire", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    await rechercherEntreprises("a", demande);
    await rechercherEntreprises("b", demande);
    expect(crm).toHaveBeenCalledTimes(1);
    expect(h.calcul.mock.calls.map((c) => c[0])).toEqual(["a", "b"]);
    vi.setSystemTime(Date.now() + MEMOIRE_MS + 1);
    await rechercherEntreprises("a", demande);
    expect(crm).toHaveBeenCalledTimes(2);
  });
});

describe("plafonds", () => {
  const sirens = (n: number, depuis = 0) =>
    Array.from({ length: n }, (_, i) => String(depuis + i).padStart(9, "0"));

  it("300 entreprises différentes sur 24 h, par apporteur", async () => {
    expect(await compterFiches("a", sirens(PLAFOND_FICHES_PAR_JOUR - 1))).toBe("ok");
    // Page de 2 nouvelles : refusée entière, et non comptée.
    expect(await compterFiches("a", sirens(2, 1000))).toBe("plafond");
    expect(await compterFiches("a", sirens(1, 2000))).toBe("ok");
    expect(await compterFiches("a", sirens(1, 3000))).toBe("plafond");
    // Déjà vue : revue sans compter. Autre apporteur : son propre compte.
    expect(await compterFiches("a", sirens(5))).toBe("ok");
    expect(await compterFiches("b", sirens(1, 3000))).toBe("ok");
    expect(await compterFiches("a", sirens(1, 3000), new Date(Date.now() + 86_400_001))).toBe("ok");
    expect([...h.zsets.values()].flatMap((z) => [...z.keys()]).join()).not.toContain("000000001");
  });

  it("plafond atteint : rien n'est montré", async () => {
    await compterFiches("a", sirens(PLAFOND_FICHES_PAR_JOUR, 5000));
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "plafond" });
    expect(h.calcul).not.toHaveBeenCalled();
  });

  it("débit par minute dépassé : aucun appel au CRM", async () => {
    h.debit = { allowed: false, panne: false };
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "plafond" });
    expect(crm).not.toHaveBeenCalled();
  });

  it("mémoire partagée coupée : refus", async () => {
    h.panneMemoire = true;
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
  });
});
