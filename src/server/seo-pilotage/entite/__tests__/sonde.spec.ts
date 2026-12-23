import { describe, expect, it, vi } from "vitest";
import {
  aliasWikidataPresent,
  comparerEntite,
  ecartsDepuisReleve,
  entiteAttendue,
  faitsDepuisReponseApi,
  legalNameDepuisHtml,
  tacheEntite,
  type FaitsApi,
} from "../sonde";
import { IDENTITE_LEGALE, WIKIDATA_QNUMBER_AXIONIA_DEFAUT } from "@/lib/identite-legale-ssot";

const attendu = { ...entiteAttendue({}), nafAttendu: "11.11A" };
const apiOk: FaitsApi = {
  nom: "EXEMPLE SAS",
  naf: "1111A",
  codePostal: attendu.codePostal,
  commune: attendu.commune,
  etat: "A",
};
const attenduInvente = { ...attendu, nomLegal: "EXEMPLE SAS" };
const siteOk = { legalNameJsonLd: "EXEMPLE SAS", llms: ["Fiche de EXEMPLE SAS."] };

describe("comparerEntite", () => {
  it("rien à signaler quand tout concorde", () => {
    expect(comparerEntite(apiOk, siteOk, attenduInvente)).toEqual([]);
  });
  it("signale nom, siège, NAF, état, JSON-LD et llms", () => {
    const cles = comparerEntite(
      { ...apiOk, nom: "AUTRE NOM", naf: "2222B", codePostal: "00000", etat: "C" },
      { legalNameJsonLd: "Divergent", llms: ["rien"] },
      attenduInvente,
    ).map((a) => a.cle);
    expect(cles).toEqual(
      expect.arrayContaining([
        "entite-nom",
        "entite-siege",
        "entite-naf",
        "entite-etat",
        "entite-jsonld",
        "entite-llms",
      ]),
    );
  });
  it("API illisible : aucun écart tiré de l'API", () => {
    expect(comparerEntite(null, siteOk, attenduInvente)).toEqual([]);
  });
  it("NAF de référence absent : le NAF n'est pas comparé", () => {
    const a = comparerEntite({ ...apiOk, naf: "9999Z" }, siteOk, {
      ...attenduInvente,
      nafAttendu: null,
    });
    expect(a).toEqual([]);
  });
});

describe("lecture des réponses inventées", () => {
  it("API : prend la ligne du bon SIREN", () => {
    const f = faitsDepuisReponseApi(
      {
        results: [
          { siren: "000000000", nom_complet: "Autre" },
          {
            siren: IDENTITE_LEGALE.siren,
            nom_complet: "EXEMPLE SAS",
            activite_principale: "11.11A",
            etat_administratif: "A",
            siege: { code_postal: "11111", libelle_commune: "VILLE-TEST" },
          },
        ],
      },
      IDENTITE_LEGALE.siren,
    );
    expect(f).toMatchObject({ nom: "EXEMPLE SAS", naf: "11.11A", codePostal: "11111" });
    expect(faitsDepuisReponseApi({ results: [] }, IDENTITE_LEGALE.siren)).toBeNull();
    expect(faitsDepuisReponseApi("x", IDENTITE_LEGALE.siren)).toBeNull();
  });
  it("Wikidata : alias présent, absent, illisible", () => {
    const corps = { entities: { Q1: { aliases: { fr: [{ value: "Axion-IA.com" }] } } } };
    expect(aliasWikidataPresent(corps, "Q1", "Axion-IA.com")).toBe(true);
    expect(aliasWikidataPresent({ entities: { Q1: { aliases: {} } } }, "Q1", "Axion-IA.com")).toBe(
      false,
    );
    expect(aliasWikidataPresent(null, "Q1", "Axion-IA.com")).toBeNull();
  });
  it("JSON-LD : lit legalName dans un @graph", () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"Organization","legalName":"EXEMPLE SAS"}]}</script>`;
    expect(legalNameDepuisHtml(html)).toBe("EXEMPLE SAS");
    expect(legalNameDepuisHtml("<p>rien</p>")).toBeNull();
  });
});

describe("ecartsDepuisReleve", () => {
  const now = new Date("2026-12-20T00:00:00Z");
  const ecart = { cle: "entite-nom", titre: "t", quoi: "q", action: "a" };
  it("relit les écarts récents", () => {
    expect(
      ecartsDepuisReleve({ releveLe: "2026-12-16T00:00:00Z", ecarts: [ecart] }, now),
    ).toHaveLength(1);
  });
  it("se tait si vieux, illisible ou clé étrangère", () => {
    expect(ecartsDepuisReleve({ releveLe: "2026-01-01T00:00:00Z", ecarts: [ecart] }, now)).toEqual(
      [],
    );
    expect(ecartsDepuisReleve(null, now)).toEqual([]);
    expect(
      ecartsDepuisReleve(
        { releveLe: "2026-12-16T00:00:00Z", ecarts: [{ ...ecart, cle: "x" }] },
        now,
      ),
    ).toEqual([]);
  });
});

describe("tacheEntite", () => {
  it("éteinte par défaut : aucun appel réseau ni écriture", async () => {
    const fetcher = vi.fn();
    const upsert = vi.fn();
    const r = await tacheEntite({
      prisma: { contentGenConfig: { upsert } } as never,
      env: {},
      fetcher: fetcher as never,
    });
    expect(r).toEqual({ issue: "saute", motif: "sonde_entite_eteinte" });
    expect(fetcher).not.toHaveBeenCalled();
    expect(upsert).not.toHaveBeenCalled();
  });
  it("allumée : lit, compare, écrit le relevé, sans écriture externe", async () => {
    const appels: string[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      appels.push(`${init?.method ?? "GET"} ${new URL(url).hostname}`);
      if (url.includes("recherche-entreprises")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                siren: IDENTITE_LEGALE.siren,
                nom_complet: "NOM DIFFERENT",
                etat_administratif: "A",
                siege: {
                  code_postal: IDENTITE_LEGALE.codePostal,
                  libelle_commune: IDENTITE_LEGALE.ville,
                },
              },
            ],
          }),
        );
      }
      if (url.includes("wikidata")) {
        return new Response(JSON.stringify({ entities: { Q42: { aliases: {} } } }));
      }
      return new Response("texte");
    });
    const upsert = vi.fn(async () => ({}));
    const r = await tacheEntite({
      prisma: { contentGenConfig: { upsert } } as never,
      env: { ENTITE_SONDE_ENABLED: "true", WIKIDATA_QNUMBER_AXIONIA: "Q42" },
      fetcher: fetcher as never,
      hote: "exemple.test",
      maintenant: () => new Date("2026-12-16T00:00:00Z"),
    });
    expect(r.issue).toBe("fait");
    if (r.issue === "fait") {
      expect(r.ecarts).toBeGreaterThan(0);
      expect(r.statuts["wikidata"]).toBe("alias_absent");
    }
    expect(upsert).toHaveBeenCalledOnce();
    expect(appels.every((a) => a.startsWith("GET "))).toBe(true);
  });

  it("sans variable d'environnement, lit l'entité Wikidata du SSOT", async () => {
    const urls: string[] = [];
    const fetcher = vi.fn(async (url: string) => {
      urls.push(url);
      return new Response("{}");
    });
    await tacheEntite({
      prisma: { contentGenConfig: { upsert: vi.fn(async () => ({})) } } as never,
      env: { ENTITE_SONDE_ENABLED: "true" },
      fetcher: fetcher as never,
      hote: "exemple.test",
    });
    expect(
      urls.some((u) => u.endsWith(`/Special:EntityData/${WIKIDATA_QNUMBER_AXIONIA_DEFAUT}.json`)),
    ).toBe(true);
  });

  it("se présente à Wikidata et à l'API (Wikimedia refuse un agent anonyme)", async () => {
    const agents: (string | null)[] = [];
    const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
      if (!url.includes("exemple.test")) {
        agents.push(new Headers(init?.headers).get("user-agent"));
      }
      return new Response("{}");
    });
    await tacheEntite({
      prisma: { contentGenConfig: { upsert: vi.fn(async () => ({})) } } as never,
      env: { ENTITE_SONDE_ENABLED: "true" },
      fetcher: fetcher as never,
      hote: "exemple.test",
    });
    expect(agents).toHaveLength(2);
    for (const a of agents) expect(a).toContain("Axion-IA.com");
  });
});
