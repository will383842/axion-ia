// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";

import { CLE_CONTROLE, CLE_OUVERTURE_AUTO, cleVague } from "@/lib/cas-concrets/ouverture-etat";
import type { LigneReglage } from "@/lib/cas-concrets/ouverture-etat";
import type { Vague } from "@/lib/cas-concrets/vagues-config";

import { CHEMIN_HUB, CHEMIN_PLAN, MENTIONS } from "../controle-en-ligne";
import { ROUTE_VAGUES, passerHorloge, type DepsHorloge } from "../horloge";
import { passerVeilleur } from "../veilleur";

const BASE = "https://site.test";
const VAGUES: ReadonlyArray<Vague> = [
  { nom: "vague-1", publiee: true, date: "2026-12-01", cas: ["A"] },
  { nom: "vague-2", publiee: false, date: "2026-12-22", cas: ["B"] },
  { nom: "vague-3", publiee: false, date: "2026-12-22", cas: ["C"] },
];
const PAGES: Record<string, string> = {
  "vague-1": "/fr/cas-concrets/a",
  "vague-2": "/fr/cas-concrets/b",
  "vague-3": "/fr/cas-concrets/c",
};
/** 23 décembre 2026, heure de Paris (UTC+1). */
const paris = (h: number, m = 0, jour = 23) => new Date(Date.UTC(2026, 11, jour, h - 1, m));

/** Faux site + fausse base + fausse mémoire. */
function monde(mode: unknown = { mode: "marche" }) {
  const m = {
    heure: paris(5, 30),
    sha: "sha-1",
    routeAbsente: false,
    casse: new Set<string>(),
    /** Réponse 200 de la route qui refuse d'ouvrir. */
    refus: null as string | null,
    /** Actions auxquelles la route répond 503. */
    muettes: new Set<string>(),
    lignes: [{ key: CLE_OUVERTURE_AUTO, value: mode }] as LigneReglage[],
    posts: [] as string[],
    messages: [] as string[],
    controles: 0,
    memoire: new Map<string, string>(),
  };
  const ouvertes = () =>
    VAGUES.filter((v) => v.publiee || m.lignes.some((l) => l.key === cleVague(v.nom)));
  const page = (u: string) =>
    `<html><head><link rel="canonical" href="${BASE}${u}"/>` +
    `<script type="application/ld+json">{"@type":"WebPage","@id":"${BASE}${u}#webpage"}</script></head>` +
    `<body><h1>Titre</h1><p>${MENTIONS.cas}</p></body></html>`;

  const faux = (async (entree: string | URL, init?: RequestInit) => {
    const u = new URL(String(entree)).pathname;
    const entetes = { "x-axion-build-sha": m.sha };
    if (u === ROUTE_VAGUES) {
      if (m.routeAbsente) return new Response("", { status: 404 });
      if (init?.method === "POST") {
        const { action } = JSON.parse(String(init.body)) as { action: string };
        m.posts.push(action);
        if (m.muettes.has(action)) return new Response("", { status: 503 });
        if (action === "ouvrir" && m.refus)
          return Response.json({ attendre: m.refus }, { headers: entetes });
        if (action === "ouvrir") {
          const v = VAGUES.find((x) => !ouvertes().includes(x))!;
          m.lignes.push({
            key: cleVague(v.nom),
            value: { date: "2026-12-23", ouverteLe: m.heure.toISOString() },
          });
          return Response.json(
            { ouverte: v.nom, reconciliation: { adresses: 1 } },
            { headers: entetes },
          );
        }
        return new Response("{}", { headers: entetes });
      }
      return Response.json(
        {
          ouvertes: ouvertes().map((v) => ({ url: PAGES[v.nom], vague: v.nom, type: "cas" })),
          fermees: VAGUES.filter((v) => !ouvertes().includes(v)).map((v) => PAGES[v.nom]),
        },
        { headers: entetes },
      );
    }
    const liste = ouvertes().map((v) => PAGES[v.nom]!);
    if (u === CHEMIN_PLAN) {
      m.controles++;
      return new Response(liste.map((p) => `<loc>${BASE}${p}</loc>`).join(""), {
        headers: entetes,
      });
    }
    if (u === CHEMIN_HUB)
      return new Response(liste.map((p) => `<a href="${p}">x</a>`).join(""), { headers: entetes });
    if (liste.includes(u) && !m.casse.has(u)) return new Response(page(u), { headers: entetes });
    return new Response("", { status: 404, headers: entetes });
  }) as typeof fetch;

  const deps: DepsHorloge = {
    base: BASE,
    secret: "s",
    vagues: VAGUES,
    fetch: faux,
    maintenant: () => m.heure,
    lireReglages: async () => m.lignes.map((l) => ({ ...l })),
    ecrireControle: async (c) => {
      m.lignes = [
        ...m.lignes.filter((l) => l.key !== CLE_CONTROLE),
        { key: CLE_CONTROLE, value: c },
      ];
    },
    memoire: {
      lire: async (c) => m.memoire.get(c) ?? null,
      ecrire: async (c, v) => void m.memoire.set(c, v),
      reserver: async (c, v) => {
        if (m.memoire.has(c)) return false;
        m.memoire.set(c, v);
        return true;
      },
      liberer: async (c) => void m.memoire.delete(c),
    },
    alerter: async (msg) => {
      m.messages.push(msg);
      return true;
    },
  };
  /** Passages toutes les 10 minutes, de `de` à `a` inclus. */
  async function jusqua(a: Date, de: Date = m.heure) {
    for (let t = de.getTime(); t <= a.getTime(); t += 10 * 60_000) {
      m.heure = new Date(t);
      await passerHorloge(deps);
    }
  }
  const vagueOuverte = (nom: string) => m.lignes.some((l) => l.key === cleVague(nom));
  return { m, deps, jusqua, vagueOuverte };
}

describe("horloge : une journée en marche", () => {
  let w: ReturnType<typeof monde>;
  beforeEach(() => {
    w = monde();
  });

  it("ouvre à 08:00 une seule vague, contrôle ensuite, dit un seul message vert", async () => {
    await w.jusqua(paris(7, 50), paris(5, 30));
    expect(w.m.posts).toEqual([]);
    expect(w.m.controles).toBe(2); // 05:30 et 07:30
    await w.jusqua(paris(20, 0), paris(8, 0));
    expect(w.m.posts).toEqual(["ouvrir", "purger"]);
    expect(w.vagueOuverte("vague-2")).toBe(true);
    expect(w.vagueOuverte("vague-3")).toBe(false);
    expect(w.m.controles).toBe(3); // puis un seul après l'ouverture
    expect(w.m.messages).toEqual([
      "Cas concrets : vague 2 ouverte, 1 pages contrôlées, tout est bon. 2 pages en ligne. Prochaine : vague 3, demain à 08:00.",
    ]);
  });

  it("un défaut bloque (3 passages, un message), puis se débloque tout seul une fois corrigé", async () => {
    w.m.casse.add(PAGES["vague-1"]!);
    await w.jusqua(paris(5, 40), paris(5, 30));
    expect(w.m.messages).toEqual([]);
    await w.jusqua(paris(5, 50), paris(5, 50));
    expect(w.m.messages).toHaveLength(1);
    expect(w.m.messages[0]).toMatch(
      /^Cas concrets : ouverture bloquée\. 2 défauts sur la vague 1 : /,
    );
    expect(w.m.messages[0]).toContain(`${BASE}/fr/cas-concrets/a : répond 404 au lieu de 200`);
    expect(w.m.messages[0]).toContain("Les pages en ligne restent en ligne. La vague 2 attend.");
    // Premier 404 : le site est réconcilié une fois, pas à chaque passage.
    expect(w.m.posts).toEqual(["reconcilier", "purger"]);
    await w.jusqua(paris(10, 0), paris(6, 0));
    expect(w.m.posts).not.toContain("ouvrir");
    expect(w.m.messages).toHaveLength(1);
    // Jamais toutes les 10 minutes : 3 passages rapprochés, puis les créneaux et une relance par heure.
    expect(w.m.controles).toBeLessThanOrEqual(2 * 8);
    w.m.casse.clear();
    await w.jusqua(paris(12, 0), paris(10, 10));
    expect(w.m.posts).toContain("ouvrir");
  });

  it("après 17:30, plus de relance horaire", async () => {
    w.m.casse.add(PAGES["vague-1"]!);
    await w.jusqua(paris(17, 40), paris(5, 30));
    const avant = w.m.controles;
    await w.jusqua(paris(23, 50), paris(18, 0));
    expect(w.m.controles).toBe(avant);
  });

  it("version du site changée : relecture, contrôle au passage suivant", async () => {
    await w.jusqua(paris(5, 30), paris(5, 30));
    w.m.sha = "sha-2";
    w.m.heure = paris(6, 0);
    expect(await passerHorloge(w.deps)).toBe("version-changee");
    expect(w.m.posts).toEqual(["reconcilier", "purger"]);
    expect(w.m.controles).toBe(1);
    w.m.heure = paris(6, 10);
    expect(await passerHorloge(w.deps)).toBe("controle-vert");
    expect(w.m.controles).toBe(2);
  });

  it("route absente : rien n'est écrit ni demandé", async () => {
    w.m.routeAbsente = true;
    await w.jusqua(paris(9, 0), paris(5, 30));
    expect(w.m.posts).toEqual([]);
    expect(w.m.controles).toBe(0);
    expect(w.m.lignes).toHaveLength(1);
  });

  it("un contrôle annulé (version changée pendant) n'est ni écrit ni compté", async () => {
    const vrai = w.deps.fetch;
    let n = 0;
    w.deps.fetch = (async (u: string | URL, i?: RequestInit) => {
      if (String(u).endsWith(CHEMIN_PLAN)) w.m.sha = `sha-${++n}`;
      const r = await vrai(u as string, i);
      if (String(u).endsWith(CHEMIN_HUB)) w.m.sha = "sha-autre";
      return r;
    }) as typeof fetch;
    expect(await passerHorloge(w.deps)).toBe("controle-annule");
    expect(w.m.lignes.some((l) => l.key === CLE_CONTROLE)).toBe(false);
    expect(w.m.messages).toEqual([]);
  });

  it("un site sans version ne vaut pas un contrôle vert", async () => {
    w.m.sha = "";
    await w.jusqua(paris(9, 0), paris(5, 30));
    expect(w.m.posts).not.toContain("ouvrir");
  });

  it("deux passages en même temps : un seul travaille", async () => {
    const issues = await Promise.all([passerHorloge(w.deps), passerHorloge(w.deps)]);
    expect(issues.sort()).toEqual(["controle-vert", "occupe"]);
    expect(w.m.controles).toBe(1);
    expect(w.m.memoire.has("cas-concrets:horloge:verrou")).toBe(false);
  });

  it("arrêt pressé pendant le contrôle : aucune ouverture demandée", async () => {
    await w.jusqua(paris(7, 50), paris(5, 30));
    const lire = w.deps.lireReglages;
    let lectures = 0;
    w.deps.lireReglages = async () => {
      const l = await lire();
      return ++lectures === 1
        ? l
        : l.map((x) => (x.key === CLE_OUVERTURE_AUTO ? { ...x, value: { mode: "arret" } } : x));
    };
    w.m.heure = paris(8, 0);
    await passerHorloge(w.deps);
    expect(w.m.posts).toEqual([]);
  });

  it("contrôle annulé après un vert : l'ancien vert n'ouvre plus, le contrôle est refait", async () => {
    await w.jusqua(paris(7, 50), paris(5, 30));
    const vrai = w.deps.fetch;
    let instable = true;
    w.deps.fetch = (async (u: string | URL, i?: RequestInit) => {
      const r = await vrai(u as string, i);
      if (instable && String(u).endsWith(CHEMIN_PLAN)) w.m.sha = "sha-2";
      return r;
    }) as typeof fetch;
    // Une mise en ligne arrive : le site change de version pendant le contrôle demandé.
    w.m.memoire.set(
      "cas-concrets:horloge:etat",
      JSON.stringify({
        ...JSON.parse(w.m.memoire.get("cas-concrets:horloge:etat")!),
        aRefaire: true,
      }),
    );
    w.m.heure = paris(8, 0);
    expect(await passerHorloge(w.deps)).toBe("controle-annule");
    expect(w.m.posts).toEqual([]);
    instable = false;
    await w.jusqua(paris(8, 10), paris(8, 10));
    expect(w.m.posts).toEqual(["reconcilier", "purger"]);
    await w.jusqua(paris(8, 20), paris(8, 20));
    expect(w.m.posts).toEqual(["reconcilier", "purger", "ouvrir", "purger"]);
  });

  it("site injoignable de 08:00 à 11:00 : rattrapage dès son retour", async () => {
    await w.jusqua(paris(7, 50), paris(5, 30));
    w.m.routeAbsente = true;
    await w.jusqua(paris(11, 0), paris(8, 0));
    expect(w.m.posts).toEqual([]);
    w.m.routeAbsente = false;
    await w.jusqua(paris(17, 50), paris(11, 10));
    expect(w.m.posts).toEqual(["ouvrir", "purger"]);
    expect(w.m.controles).toBe(4); // 05:30, 07:30, rattrapage, après l'ouverture
  });

  it("la route refuse d'ouvrir en répondant 200 : un seul message, avec la raison", async () => {
    w.m.refus = "vague-2 ne respecte pas les règles de publication : rien n'est ouvert";
    await w.jusqua(paris(9, 0), paris(5, 30));
    expect(w.m.messages).toEqual([
      "Cas concrets : la vague 2 n'a pas pu s'ouvrir. Raison : vague 2 ne respecte pas les règles de publication : rien n'est ouvert. Les pages en ligne restent en ligne. Nouvel essai dans 10 minutes.",
    ]);
  });

  it("vague déjà ouverte par un autre passage : pas d'alerte", async () => {
    w.m.refus = "vague-2 est déjà ouverte";
    await w.jusqua(paris(8, 0), paris(5, 30));
    expect(w.m.messages).toEqual([]);
  });

  it("rouge à chaque fois sur une page différente : une alerte de blocage", async () => {
    const vrai = w.deps.fetch;
    let n = 0;
    w.deps.fetch = (async (u: string | URL, i?: RequestInit) => {
      const r = await vrai(u as string, i);
      if (!String(u).endsWith(CHEMIN_PLAN)) return r;
      n++;
      return new Response((await r.text()).replace(/\/fr\/cas-concrets\/a/, n % 2 ? "/x" : "$&"), {
        status: n % 2 ? 200 : 500,
        headers: r.headers,
      });
    }) as typeof fetch;
    await w.jusqua(paris(9, 0), paris(5, 30));
    expect(w.m.posts).not.toContain("ouvrir");
    expect(w.m.messages.filter((x) => x.includes("pages différentes"))).toHaveLength(1);
  });

  it("contrôles toujours annulés : une alerte, aucune ouverture", async () => {
    const vrai = w.deps.fetch;
    w.deps.fetch = (async (u: string | URL, i?: RequestInit) => {
      const r = await vrai(u as string, i);
      if (!String(u).endsWith(CHEMIN_HUB)) return r;
      return new Response(await r.text(), { headers: { "x-axion-build-sha": "sha-ancien" } });
    }) as typeof fetch;
    await w.jusqua(paris(12, 0), paris(5, 30));
    expect(w.m.posts).toEqual(["purger"]);
    expect(w.m.messages).toHaveLength(1);
    expect(w.m.messages[0]).toContain("deux versions du site répondent en même temps");
  });

  it("un message qui ne part pas est retenté", async () => {
    w.m.casse.add(PAGES["vague-1"]!);
    let essais = 0;
    w.deps.alerter = async () => ++essais > 1;
    await w.jusqua(paris(8, 0), paris(5, 30));
    expect(essais).toBe(2);
  });
});

describe("horloge : essai et arrêt", () => {
  it("essai : tout tourne, rien n'est ouvert, un message par jour", async () => {
    const w = monde({ mode: "essai" });
    await w.jusqua(paris(12, 0), paris(5, 30));
    await w.jusqua(paris(12, 0, 24), paris(5, 30, 24));
    expect(w.m.posts).toEqual([]);
    expect(w.m.messages).toEqual(
      Array(2).fill(
        "Cas concrets, essai : aujourd'hui j'aurais ouvert la vague 2. Rien n'a été ouvert.",
      ),
    );
  });

  it("essai : dit pourquoi la vague attendrait", async () => {
    const w = monde({ mode: "essai" });
    w.m.casse.add(PAGES["vague-1"]!);
    await w.jusqua(paris(12, 0), paris(5, 30));
    expect(w.m.messages.filter((x) => x.includes("essai"))).toEqual([
      "Cas concrets, essai : la vague 2 attendrait. Raison : le dernier contrôle des pages en ligne n'est pas vert. Rien n'a été ouvert.",
    ]);
  });

  it.each(["arret", "absent", "illisible"])(
    "%s : un contrôle par jour, aucun message, aucune ouverture",
    async (cas) => {
      const w = monde(cas === "arret" ? { mode: "arret" } : "n'importe quoi");
      if (cas === "absent") w.m.lignes = [];
      await w.jusqua(paris(20, 0), paris(5, 30));
      expect(w.m.controles).toBe(1);
      expect(w.m.posts).toEqual([]);
      expect(w.m.messages).toEqual([]);
    },
  );
});

describe("veilleur du site", () => {
  const lancer = async (lignes: LigneReglage[], heure = paris(9, 0, 25)) => {
    const dits = new Set<string>();
    const messages: string[] = [];
    const deps = {
      maintenant: () => heure,
      lireReglages: async () => lignes,
      reserver: async (c: string) => !dits.has(c) && !!dits.add(c),
      liberer: async (c: string) => void dits.delete(c),
      alerter: async (m: string) => {
        messages.push(m);
        return true;
      },
    };
    await passerVeilleur(deps);
    await passerVeilleur(deps);
    return messages;
  };
  const marche = { key: CLE_OUVERTURE_AUTO, value: { mode: "marche" } };
  const controle = (fin: Date) => ({
    key: CLE_CONTROLE,
    value: {
      debut: fin.toISOString(),
      fin: fin.toISOString(),
      sha: "a",
      vert: true,
      derniereVague: "vague-1",
      pages: 1,
      defauts: [],
    },
  });

  it("marche et plus de 26 h sans contrôle : un seul message par jour", async () => {
    expect(await lancer([marche, controle(paris(5, 30, 23))])).toHaveLength(1);
    expect(await lancer([marche])).toHaveLength(1);
  });

  it("contrôle récent, ou mode autre que marche : silence", async () => {
    expect(await lancer([marche, controle(paris(7, 30, 25))])).toEqual([]);
    expect(await lancer([{ key: CLE_OUVERTURE_AUTO, value: { mode: "essai" } }])).toEqual([]);
  });
});

describe("horloge : site ou Cloudflare non rafraîchi après une ouverture", () => {
  it("purge ratée : recommence au passage suivant, réconcilier d'abord", async () => {
    const w = monde();
    await w.jusqua(paris(7, 50), paris(5, 30));
    w.m.muettes.add("purger");
    await w.jusqua(paris(8, 0), paris(8, 0));
    expect(w.m.posts).toEqual(["ouvrir", "purger"]);
    w.m.muettes.clear();
    await w.jusqua(paris(8, 20), paris(8, 10));
    expect(w.m.posts).toEqual(["ouvrir", "purger", "reconcilier", "purger"]);
  });

  it("ouverture sans réponse : le site est rafraîchi au passage suivant", async () => {
    const w = monde();
    await w.jusqua(paris(7, 50), paris(5, 30));
    w.m.muettes.add("ouvrir");
    await w.jusqua(paris(8, 0), paris(8, 0));
    w.m.muettes.clear();
    w.m.posts = [];
    await w.jusqua(paris(8, 10), paris(8, 10));
    expect(w.m.posts.slice(0, 2)).toEqual(["reconcilier", "purger"]);
  });

  it("404 d'une page ouverte et purge ratée : la purge est redemandée au passage suivant", async () => {
    const w = monde();
    w.m.casse.add("/fr/cas-concrets/a");
    w.m.muettes.add("purger");
    await w.jusqua(paris(5, 30), paris(5, 30));
    expect(w.m.posts).toEqual(["reconcilier", "purger"]);
    w.m.muettes.clear();
    await w.jusqua(paris(5, 40), paris(5, 40));
    expect(w.m.posts).toEqual(["reconcilier", "purger", "reconcilier", "purger"]);
    // Purge réussie : elle n'est plus redemandée, même si la page reste en défaut.
    await w.jusqua(paris(6, 0), paris(5, 50));
    expect(w.m.posts).toHaveLength(4);
  });
});
