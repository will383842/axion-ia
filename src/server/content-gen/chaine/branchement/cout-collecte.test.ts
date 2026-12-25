/**
 * Coût des rôles à outils web (essai C44) : cache des invites, second appel évité, mesure réelle.
 * Aucun réseau : l'API, la réservation et le solde sont injectés.
 */
import { describe, expect, it, vi } from "vitest";
import type { ReponseMessages } from "../../clients/claude-search";
import { schemaJsonDe } from "../roles/schema-json";
import { schemaSortieCollecteur } from "../roles/collecteur-faits";
import { MODELES_ROLES, type OutilWeb } from "../roles/commun";
import { creerAppelModeleChaine, type DependancesAppelChaine } from "./appel-modele-io";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type J = any;

function montage(...reponses: unknown[]) {
  const appeler = vi.fn(async (_c: Record<string, unknown>) => reponses.shift() as ReponseMessages);
  const appel = creerAppelModeleChaine("job", "blog_article", {
    reserver: vi.fn(async () => ({ model: "m", reservation: { id: "L1" } })),
    solder: vi.fn(async () => undefined),
    appeler,
    env: { DATABASE_URL: "postgresql://u:p@db.interne:5432/axion" },
  } as unknown as DependancesAppelChaine);
  return { appel, corps: () => appeler.mock.calls.map((c) => structuredClone(c[0]) as J) };
}
const REQUETE = {
  system: "Consigne",
  user: "Question",
  maxTokens: 6000,
  role: "collecteur" as const,
  modele: MODELES_ROLES.collecteur,
  outils: ["web_search", "web_fetch"] as OutilWeb[],
  maxRecherches: 8,
  maxLectures: 10,
  schemaJson: schemaJsonDe(schemaSortieCollecteur),
};
const FAIT = {
  enonce: "La remise est de 12 %.",
  valeur: "12 %",
  extrait: "La remise moyenne est de 12 % en août.",
  url: "https://a.example/p",
  editeur: "E",
  datePublication: "2025-09-12",
  confiance: "haute",
  texteReference: false,
};
const JSON_FAITS = JSON.stringify({ faits: [FAIT] });
const page = {
  type: "web_fetch_tool_result",
  content: {
    type: "web_fetch_result",
    url: FAIT.url,
    content: { source: { type: "text", data: FAIT.extrait } },
  },
};
const texte = (text: string) => ({ type: "text", text });
const usage = { input_tokens: 100, output_tokens: 10 };

describe("cache des invites", () => {
  it("appel à outils : marqueurs de cache posés, consigne et question inchangées", async () => {
    const m = montage({ content: [page, texte(JSON_FAITS)], stop_reason: "end_turn", usage });
    await m.appel(REQUETE);
    const [c] = m.corps();
    expect(c.cache_control).toEqual({ type: "ephemeral" });
    expect(c.system).toEqual([
      { type: "text", text: "Consigne", cache_control: { type: "ephemeral" } },
    ]);
    expect(c.messages).toEqual([{ role: "user", content: "Question" }]);
  });

  it("reprise d'un tour en pause : même consigne, mêmes outils, cache demandé", async () => {
    const m = montage(
      { content: [page], stop_reason: "pause_turn", usage },
      { content: [texte(JSON_FAITS)], stop_reason: "end_turn", usage },
    );
    await m.appel(REQUETE);
    const [c1, c2] = m.corps();
    expect(c2.system).toEqual(c1.system);
    expect(c2.tools).toEqual(c1.tools);
    expect(c2.cache_control).toEqual({ type: "ephemeral" });
    expect(c2.messages[1]).toEqual({ role: "assistant", content: [page] });
  });

  it("appel sans outil : corps inchangé, aucun cache", async () => {
    const m = montage({ content: [texte(JSON_FAITS)], stop_reason: "end_turn", usage });
    const { outils: _o, maxRecherches: _r, maxLectures: _l, ...sans } = REQUETE;
    await m.appel(sans);
    expect(JSON.stringify(m.corps())).not.toContain("cache_control");
    expect(m.corps()[0].system).toBe("Consigne");
  });
});

it("JSON coupé en plusieurs blocs par les citations : recollé, aucun second appel payé", async () => {
  const i = JSON_FAITS.indexOf("moyenne");
  const m = montage({
    content: [
      page,
      texte("Voici."),
      page,
      texte(JSON_FAITS.slice(0, i)),
      texte(JSON_FAITS.slice(i)),
    ],
    stop_reason: "end_turn",
    usage,
  });
  const r = await m.appel(REQUETE);
  expect(m.corps()).toHaveLength(1);
  expect(JSON.parse(r.texte).faits[0].extrait).toBe(FAIT.extrait);
});

it("mesure réelle : requêtes, recherches, lectures et jetons de toutes les passes", async () => {
  const m = montage(
    {
      content: [page],
      stop_reason: "pause_turn",
      usage: {
        input_tokens: 100,
        output_tokens: 10,
        cache_creation_input_tokens: 2000,
        cache_read_input_tokens: 5000,
        server_tool_use: { web_search_requests: 3, web_fetch_requests: 4 },
      },
    },
    { content: [texte("notes {illisibles")], stop_reason: "end_turn", usage },
    { content: [texte(JSON_FAITS)], stop_reason: "end_turn", usage },
  );
  const r = await m.appel(REQUETE);
  expect(r.mesure).toEqual({
    requetes: 3,
    miseEnForme: true,
    recherches: 3,
    lectures: 4,
    jetonsEntree: 300,
    jetonsCacheLus: 5000,
    jetonsCacheEcrits: 2000,
    jetonsSortie: 30,
  });
});
