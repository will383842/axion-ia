/** L'horloge : route et site factices, base et Redis en mémoire. */
import { describe, expect, it, vi } from "vitest";

import { PAGES_OUVERTES } from "@/features/pages-apporteurs/interrupteurs";
import {
  CLE_CONTROLE,
  CLE_DEPART,
  CLE_GOOGLE,
  CLE_OUVERTURE_AUTO,
  type MesureGoogle,
} from "@/features/pages-apporteurs/vagues/etat";

import { ROUTE_PAGES, passerHorloge, type DepsHorloge } from "../horloge";

import { BASE, chemin, page, repondre, site } from "./site-factice";

type Decision = Record<string, unknown>;

function monde() {
  const s = site(PAGES_OUVERTES);
  const lignes = new Map<string, unknown>();
  const redis = new Map<string, string>();
  const messages: string[] = [];
  const posts: string[] = [];
  const m = {
    s,
    lignes,
    redis,
    messages,
    posts,
    instant: new Date("2027-01-10T09:00:00Z"),
    decision: { attendre: "trop tôt", code: "trop-tot" } as Decision,
    /** Réponse à POST ouvrir : `null` = coupure. */
    ouvrir: { ouverte: "vague-2", slugs: ["x"], google: "mesure", reconciliation: {} } as Record<
      string,
      unknown
    > | null,
    mesures: 0,
    routeAbsente: false,
    relectureEnPanne: false,
    avantDecision: () => {},
  };
  const route = () => ({
    mode: "marche",
    ouvertes: PAGES_OUVERTES.map((slug) => ({
      slug,
      url: `${BASE}${chemin(slug)}`,
      vague: "plancher",
      ouverteLe: "2026-12-27T00:00:00.000Z",
    })),
    fermees: [`${BASE}${chemin("fermee")}`],
    prochaine: { nom: "vague-2", slugs: ["x"], sautees: [], decision: m.decision },
    contrat: "2.11",
  });
  const fetchFactice = (async (u: string, init?: RequestInit) => {
    if (new URL(u).pathname !== ROUTE_PAGES) return repondre(s, u);
    if (m.routeAbsente) return new Response("non", { status: 404 });
    if (init?.method !== "POST") {
      m.avantDecision();
      return new Response(JSON.stringify(route()), { headers: { "x-axion-build-sha": s.sha } });
    }
    const { action } = JSON.parse(String(init.body)) as { action: string };
    posts.push(action);
    if (m.relectureEnPanne) return new Response("panne", { status: 500 });
    if (action === "ouvrir") {
      if (!m.ouvrir) throw new Error("coupure");
      return new Response(JSON.stringify(m.ouvrir));
    }
    return new Response(JSON.stringify(action === "reconcilier" ? { adresses: 1 } : {}));
  }) as unknown as typeof fetch;

  const deps: DepsHorloge = {
    base: BASE,
    secret: "s",
    fetch: fetchFactice,
    maintenant: () => m.instant,
    lireReglages: async () => [...lignes].map(([key, value]) => ({ key, value })),
    ecrire: async (cle, valeur) => void lignes.set(cle, valeur),
    arreter: async () => void lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" }),
    creer: async (cle, valeur) => void (lignes.has(cle) || lignes.set(cle, valeur)),
    memoire: {
      lire: async (c) => redis.get(c) ?? null,
      ecrire: async (c, v) => void redis.set(c, v),
      reserver: async (c, v) => !redis.has(c) && Boolean(redis.set(c, v)),
      liberer: async (c) => void redis.delete(c),
    },
    alerter: async (x) => {
      messages.push(x);
      return true;
    },
    mesurer: async (): Promise<MesureGoogle> => {
      m.mesures++;
      return {
        jour: "2027-01-10",
        etat: "indisponible",
        derniereReussite: null,
        pages: {},
        essais: 1,
        essaiLe: m.instant.toISOString(),
      };
    },
  };
  const passer = async (n = 1) => {
    let issue = "";
    for (let i = 0; i < n; i++) {
      issue = await passerHorloge(deps);
      m.instant = new Date(m.instant.getTime() + 10 * 60_000);
    }
    return issue;
  };
  return { ...m, m, deps, passer };
}

describe("l'horloge", () => {
  it("route absente : rien", async () => {
    const w = monde();
    w.m.routeAbsente = true;
    expect(await w.passer()).toBe("route-absente");
    expect(w.lignes.size).toBe(0);
  });

  it("contrôle vert : écrit, départ noté une seule fois, Google mesuré et jamais présenté comme réussi", async () => {
    const w = monde();
    expect(await w.passer()).toBe("controle-vert");
    expect(w.lignes.get(CLE_CONTROLE)).toMatchObject({ vert: true, sha: "abc", pages: 13 });
    const depart = w.lignes.get(CLE_DEPART);
    expect(depart).toBeTruthy();
    expect(w.lignes.get(CLE_GOOGLE)).toMatchObject({ etat: "indisponible", pages: {} });
    await w.passer(2);
    expect(w.lignes.get(CLE_DEPART)).toEqual(depart);
    expect(w.m.mesures).toBe(1);
    expect(w.posts).toEqual([]);
  });

  it("contrôle rouge : pas de départ", async () => {
    const w = monde();
    w.s.pages.delete(PAGES_OUVERTES[0]!);
    w.s.plan = [];
    await w.passer();
    expect(w.lignes.has(CLE_DEPART)).toBe(false);
  });

  it("nouvelle version du site : relire puis purger, sans contrôler", async () => {
    const w = monde();
    await w.passer();
    w.s.sha = "def";
    expect(await w.passer()).toBe("version-changee");
    expect(w.posts).toEqual(["reconcilier", "purger"]);
  });

  it("relecture en panne après une mise en ligne : un seul message après trois passages", async () => {
    const w = monde();
    await w.passer();
    w.s.sha = "def";
    w.m.relectureEnPanne = true;
    await w.passer(2);
    expect(w.messages).toEqual([]);
    await w.passer(3);
    expect(w.messages).toHaveLength(1);
    expect(w.messages[0]).toMatch(/mise en ligne/);
    // Réparé : le compte repart de zéro.
    w.m.relectureEnPanne = false;
    await w.passer();
    w.redis.delete([...w.redis.keys()].find((c) => c.includes("relecture:"))!);
    w.s.sha = "ghi";
    w.m.relectureEnPanne = true;
    await w.passer(2);
    expect(w.messages).toHaveLength(1);
  });

  it("retour à la version d'avant : le compte des relectures ratées repart de zéro", async () => {
    const w = monde();
    await w.passer();
    const avant = w.s.sha;
    w.s.sha = "def";
    w.m.relectureEnPanne = true;
    await w.passer(2);
    w.s.sha = avant;
    await w.passer();
    w.s.sha = "ghi";
    await w.passer(2);
    expect(w.messages).toEqual([]);
    await w.passer();
    expect(w.messages).toHaveLength(1);
  });

  it("relecture en panne, ouvertures arrêtées : silence", async () => {
    const w = monde();
    await w.passer();
    w.lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" });
    w.s.sha = "def";
    w.m.relectureEnPanne = true;
    await w.passer(4);
    expect(w.messages).toEqual([]);
  });

  it("la règle dit oui : ouvrir puis purger, et un message", async () => {
    const w = monde();
    w.m.decision = { ouvrir: { nom: "vague-2", slugs: ["x"], sautees: [] }, google: "date" };
    w.m.ouvrir = { ouverte: "vague-2", slugs: ["x"], google: "date", reconciliation: {} };
    await w.passer();
    expect(w.posts).toEqual(["ouvrir", "purger"]);
    expect(w.messages.join()).toMatch(/Google non mesuré, ouverture par la date/);
  });

  it("coupure pendant l'ouverture : pas de doublon, relecture et purge rejouées", async () => {
    const w = monde();
    w.m.decision = { ouvrir: { nom: "vague-2", slugs: ["x"], sautees: [] }, google: "mesure" };
    w.m.ouvrir = null;
    await w.passer();
    w.m.decision = { attendre: "déjà ouvert", code: "jour" };
    await w.passer();
    expect(w.posts).toEqual(["ouvrir", "reconcilier", "purger"]);
  });

  it("Arrêter pressé pendant le contrôle : aucune demande d'ouverture", async () => {
    const w = monde();
    w.m.decision = { ouvrir: { nom: "vague-2", slugs: ["x"], sautees: [] }, google: "mesure" };
    let lectures = 0;
    w.m.avantDecision = () => {
      if (++lectures === 2) w.lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" });
    };
    await w.passer();
    expect(w.posts).toEqual([]);
  });

  it("page fermée visible trois fois : arrêt écrit, alerte, plus d'ouverture", async () => {
    const w = monde();
    w.s.pages.set("fermee", page("fermee"));
    w.m.decision = { attendre: "contrôle rouge", code: "controle" };
    await w.passer(2);
    expect(w.lignes.has(CLE_OUVERTURE_AUTO)).toBe(false);
    await w.passer();
    expect(w.lignes.get(CLE_OUVERTURE_AUTO)).toMatchObject({ mode: "arret" });
    expect(w.messages.join()).toMatch(/ARRÊTÉES/);
  });

  it("page fermée visible, mode lu à l'arrêt : l'arrêt est demandé quand même (il a pu changer)", async () => {
    const w = monde();
    w.lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" });
    w.s.pages.set("fermee", page("fermee"));
    let demandes = 0;
    w.deps.arreter = async () => void demandes++;
    await w.passer(3);
    expect(demandes).toBe(1);
  });

  it("défaut sur une page ouverte, confirmé trois fois : alerte sans arrêt", async () => {
    const w = monde();
    w.s.pages.set(PAGES_OUVERTES[0]!, "<h1>a</h1><h1>b</h1>");
    await w.passer(3);
    expect(w.messages.join()).toMatch(/défaut/);
    expect(w.lignes.has(CLE_OUVERTURE_AUTO)).toBe(false);
  });

  it("contrat non compatible : un message par jour", async () => {
    const w = monde();
    w.m.decision = { attendre: "le contrat actif (2.12) n'est pas compatible", code: "contrat" };
    await w.passer(3);
    expect(w.messages.filter((x) => x.includes("2.12"))).toHaveLength(1);
  });

  it("version refusée juste après un contrôle vert : signalée, jamais en silence", async () => {
    const w = monde();
    w.m.decision = { attendre: "version différente", code: "version" };
    await w.passer(3);
    expect(w.messages.filter((x) => x.includes("version différente"))).toHaveLength(1);
  });

  it("Google insuffisant : silence avant 21 jours, puis une alerte par semaine", async () => {
    const w = monde();
    const alertes = () => w.messages.filter((x) => x.includes("Le groupe suivant attend"));
    for (const [jours, attendu] of [
      [20, 0],
      [21, 1],
      [27, 1],
      [28, 2],
    ] as const) {
      w.m.decision = { attendre: "insuffisant", code: "insuffisant", jours };
      await w.passer();
      expect(alertes(), String(jours)).toHaveLength(attendu);
    }
  });

  it("mode arrêt : ni mesure Google ni demande", async () => {
    const w = monde();
    w.lignes.set(CLE_OUVERTURE_AUTO, { mode: "arret" });
    w.m.decision = { ouvrir: { nom: "vague-2", slugs: ["x"], sautees: [] }, google: "mesure" };
    await w.passer(2);
    expect(w.posts).toEqual([]);
    expect(w.m.mesures).toBe(0);
  });

  it("base en panne : le passage échoue, rien n'est écrit ni demandé", async () => {
    const w = monde();
    w.deps.lireReglages = vi.fn(async () => {
      throw new Error("base en panne");
    });
    await expect(passerHorloge(w.deps)).rejects.toThrow("base en panne");
    expect(w.posts).toEqual([]);
    expect(w.redis.size).toBe(0);
  });
});
