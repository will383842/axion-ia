/** Lecture de l'annuaire : CRM, base et mémoire simulés, données inventées. */
// @vitest-environment node
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  statut: "signe",
  ouvert: true,
  ecrire: vi.fn(async (..._a: unknown[]) => undefined),
  lectures: vi.fn(),
  calcul: vi.fn(async (..._a: unknown[]) => "disponible" as string),
  zsets: new Map<string, Map<string, number>>(),
  valeurs: new Map<string, { v: string; fin: number }>(),
  panneMemoire: false,
  debit: { allowed: true, panne: false },
  debits: [] as { cle: string; limit: number; surPanne?: string }[],
  jourPlein: false,
  duree: vi.fn((_ms: number, f: () => unknown) => f()),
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
  DUREE_REPONSE_MS: 2000,
  aDureeFixe: h.duree,
  verifierDisponibilite: h.calcul,
}));
vi.mock("../../verifications-enregistrees", () => ({ enregistrerFicheOuverte: h.ecrire }));
vi.mock("../ouverture", () => ({ annuaireOuvertPour: async () => h.ouvert }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (cle: string, c: { limit: number; surPanne?: string }) => {
    h.debits.push({ cle, ...c });
    return h.jourPlein && cle.includes(":jour:") ? { allowed: false, panne: false } : h.debit;
  },
}));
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
          set: (c: string, v: string, _px: string, ms: number, nx: string) =>
            ops.push(() => {
              if (nx === "NX" && (h.valeurs.get(c)?.fin ?? 0) > Date.now()) return null;
              h.valeurs.set(c, { v, fin: Date.now() + ms });
              return "OK";
            }),
          get: (c: string) => ops.push(() => h.valeurs.get(c)?.v ?? null),
          exec: async () => {
            if (h.panneMemoire) throw new Error("coupé");
            return ops.map((op) => [null, op()]);
          },
        };
      },
    },
  };
});

import { captureException } from "@sentry/nextjs";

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
  h.ouvert = true;
  h.ecrire.mockReset().mockResolvedValue(undefined);
  h.panneMemoire = false;
  h.debit = { allowed: true, panne: false };
  h.zsets.clear();
  h.valeurs.clear();
  h.debits.length = 0;
  h.jourPlein = false;
  h.duree.mockClear();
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

describe("chaque essai est neuf", () => {
  it("nonce, horodatage et signature neufs après 503, 409, 429 et coupure", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const suite = [503, 503, 409, 429, 0, 200];
    crm = vi.fn(async () => {
      const statut = suite.shift()!;
      if (statut === 0) throw new TypeError("coupure");
      return new Response(JSON.stringify(RESULTAT), { status: statut });
    });
    const instants: string[] = [];
    for (let i = 0; i < 6; i++) {
      vi.setSystemTime(Date.now() + 1000);
      instants.push(String(Math.floor(Date.now() / 1000)));
      const r = await rechercherEntreprises("a", demande);
      expect(r.etat).toBe(i < 5 ? "indisponible" : "ok");
    }
    const entetes = crm.mock.calls.map((c) => (c[1] as RequestInit).headers) as Record<
      string,
      string
    >[];
    for (const e of entetes) expect(e["Content-Type"]).toBe("application/json");
    expect(entetes.map((e) => e["X-Espace-Timestamp"])).toEqual(instants);
    expect(new Set(entetes.map((e) => e["X-Espace-Nonce"])).size).toBe(6);
    expect(new Set(entetes.map((e) => e["X-Espace-Signature"])).size).toBe(6);
    // Le CRM n'accepte qu'un UUID.
    for (const e of entetes)
      expect(e["X-Espace-Nonce"]).toMatch(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  });

  it("deux demandes différentes ne partagent jamais une réponse gardée", async () => {
    await rechercherEntreprises("a", demande);
    await rechercherEntreprises("a", { departements: ["69"] });
    expect(crm).toHaveBeenCalledTimes(2);
  });

  it("la réponse attend la durée commune", async () => {
    await rechercherEntreprises("a", demande);
    await lireFicheEntreprise("a", SIRET);
    expect(h.duree.mock.calls.map((c) => c[0])).toEqual([2000, 2000]);
  });
});

describe("canal fermé ou mal réglé", () => {
  it("404 du canal lui-même : indisponible et signalé, jamais « introuvable »", async () => {
    crm = repondre(404);
    vi.mocked(captureException).mockClear();
    expect(await lireFicheEntreprise("a", SIRET)).toEqual({ etat: "indisponible" });
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it("réglage absent : signalé", async () => {
    vi.stubEnv("CRM_ESPACE_SECRET", "");
    vi.mocked(captureException).mockClear();
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it("400 (texte trop vague pour le CRM) : demande à revoir, pas une panne", async () => {
    crm = repondre(400, { erreur: "requete_invalide" });
    vi.mocked(captureException).mockClear();
    expect(await rechercherEntreprises("a", { texte: "SAS" })).toEqual({
      etat: "demande_invalide",
    });
    expect(captureException).not.toHaveBeenCalled();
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
    crm = vi.fn(
      async () => new Response("", { status: 404, headers: { "X-Request-Id": "essai" } }),
    );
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

describe("article 3.5 : seule la fiche ouverte est enregistrée", () => {
  beforeEach(() => {
    crm = vi.fn(async (...a: unknown[]) =>
      Response.json(
        String(a[0]).endsWith(CHEMIN_FICHE)
          ? { ...FICHE, siren: SIRET.slice(0, 9), siret: SIRET }
          : RESULTAT,
      ),
    );
  });

  it("la liste montre « disponible » et n'écrit rien", async () => {
    const r = await rechercherEntreprises("a", demande);
    expect(r.etat === "ok" && r.entreprises[0]!.disponibilite).toBe("disponible");
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("la fiche « disponible » est écrite pour l'apporteur qui l'ouvre", async () => {
    const r = await lireFicheEntreprise("a", SIRET);
    expect(r.etat === "ok" && r.fiche.disponibilite).toBe("disponible");
    expect(h.ecrire.mock.calls).toEqual([["a", SIRET]]);
  });

  it.each(["non_disponible", "deja_a_vous"])("fiche « %s » : rien n'est écrit", async (reponse) => {
    h.calcul.mockResolvedValue(reponse);
    expect((await lireFicheEntreprise("a", SIRET)).etat).toBe("ok");
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("écriture en échec : la fiche ne dit pas « disponible » ; la liste n'en dépend pas", async () => {
    h.ecrire.mockRejectedValue(new Error("base"));
    expect(await lireFicheEntreprise("a", SIRET)).toEqual({ etat: "indisponible" });
    expect((await rechercherEntreprises("a", demande)).etat).toBe("ok");
  });

  it("contrat qui n'ouvre pas l'annuaire : ni CRM, ni écriture", async () => {
    h.ouvert = false;
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
    expect(crm).not.toHaveBeenCalled();
    expect(h.ecrire).not.toHaveBeenCalled();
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
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "trop_vite" });
    expect(crm).not.toHaveBeenCalled();
  });

  it("demandes du jour épuisées : aucun appel au CRM", async () => {
    h.jourPlein = true;
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "plafond" });
    expect(crm).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 400],
    ["0", 400],
    ["1,5", 400],
    ["50", 50],
  ])("demandes par jour réglées à %j : %i", async (valeur, attendu) => {
    vi.stubEnv("APPORTEUR_ANNUAIRE_PLAFOND", valeur);
    await rechercherEntreprises("a", demande);
    expect(h.debits.find((d) => d.cle.includes(":jour:"))?.limit).toBe(attendu);
  });

  it("chaque compteur est propre à l'apporteur et refuse sur panne", async () => {
    await rechercherEntreprises("a", demande);
    await lireFicheEntreprise("b", SIRET);
    expect(h.debits.map((d) => [d.cle.split(":").slice(1).join(":"), d.limit, d.surPanne])).toEqual(
      ["a", "b"].flatMap((id) => [
        [`debit:${id}`, 30, "refuser"],
        [`jour:${id}`, 400, "refuser"],
      ]),
    );
  });

  it("mémoire partagée coupée : refus", async () => {
    h.panneMemoire = true;
    expect(await rechercherEntreprises("a", demande)).toEqual({ etat: "indisponible" });
  });
});

describe("suivi dans le temps", () => {
  const dispo = async (id: string) => {
    const r = await lireFicheEntreprise(id, SIRET);
    return r.etat === "ok" ? r.fiche.disponibilite : r.etat;
  };
  beforeEach(() => {
    crm = repondre(200, { ...FICHE, siren: SIRET.slice(0, 9), siret: SIRET });
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  it("la réponse montrée ne change pas avant 24 h, même relue, puis se met à jour", async () => {
    const debut = Date.now();
    expect(await dispo("a")).toBe("disponible");
    h.calcul.mockResolvedValue("non_disponible");
    for (const heures of [1, 12, 23.9]) {
      vi.setSystemTime(debut + heures * 3_600_000);
      expect(await dispo("a")).toBe("disponible");
    }
    vi.setSystemTime(debut + 24.1 * 3_600_000);
    expect(await dispo("a")).toBe("non_disponible");
  });

  it("« Déjà à vous » est toujours à jour ; un autre apporteur n'en est pas touché", async () => {
    expect(await dispo("a")).toBe("disponible");
    h.calcul.mockImplementation(async (id: unknown) =>
      id === "a" ? "deja_a_vous" : "non_disponible",
    );
    expect(await dispo("a")).toBe("deja_a_vous");
    expect(await dispo("b")).toBe("non_disponible");
  });

  it("mémoire abîmée : rien n'est montré, jamais la réponse fraîche", async () => {
    await dispo("a");
    for (const [cle, x] of h.valeurs) h.valeurs.set(cle, { ...x, v: "abîmée" });
    h.calcul.mockResolvedValue("non_disponible");
    expect(await dispo("a")).toBe("indisponible");
  });

  it("aucun numéro dans la mémoire", async () => {
    await dispo("a");
    expect([...h.valeurs.keys()]).toHaveLength(1);
    expect([...h.valeurs.keys()].join()).not.toContain(SIRET.slice(0, 9));
  });
});
