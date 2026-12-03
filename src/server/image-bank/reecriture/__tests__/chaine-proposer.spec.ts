// @vitest-environment node
// G9-11, PR-3 : la phase « proposer » sans aucun appel réel (API factice).

import { describe, expect, it, vi } from "vitest";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT } from "./fiches-exemples";

const PAGE = {
  ...CONTEXTE_AUDIT,
  lot: "L1",
  lieu: "",
  texteImage: "",
  actuel: { title: "ancien titre" },
};
const IMAGE = { type: "image", source: { type: "base64", media_type: "image/webp", data: "AA" } };
const TOUS_BONS = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, { ok: true }]));

interface Requete {
  modele: string;
  contenu: Array<{ type: string; text?: string }>;
}

function apiFactice(redaction: unknown) {
  return vi.fn(async ({ contenu }: Requete) => {
    const texte = contenu.find((b) => b.type === "text")?.text ?? "";
    const reponse = texte.startsWith("Rôle : rédacteur")
      ? redaction
      : texte.startsWith("Rôle : pilote")
        ? { validee: true, raisons: [] }
        : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    return { texte: JSON.stringify(reponse), coutUsd: 0.01 };
  });
}

async function traiter(appel: ReturnType<typeof apiFactice>) {
  const { etatNeuf, traiterFiche } = await charger("chaine.mjs");
  return traiterFiche({
    appel,
    page: PAGE,
    image: IMAGE,
    etat: etatNeuf(PAGE),
    acceptees: [],
    anglesPris: [],
    consignePilote: null,
    sauver: () => {},
  });
}

const redactions = (appel: ReturnType<typeof apiFactice>) =>
  appel.mock.calls
    .map(([r]) => r)
    .filter((r) => r.contenu.some((b) => b.text?.startsWith("Rôle : rédacteur")));

describe("chaîne d'une fiche", () => {
  it("valide au premier tour une fiche à la note maximale", async () => {
    const etat = await traiter(apiFactice(FICHE_AUDIT));
    expect(etat).toMatchObject({ statut: "validee", tours: 1, arbitre: false, rates: [] });
  });

  it("s'arrête après trois tours et un seul arbitrage Opus", async () => {
    const appel = apiFactice({ ...FICHE_AUDIT, caption: "L'audit à 490 € pour tous." });
    const etat = await traiter(appel);
    expect(etat).toMatchObject({ statut: "refusee", tours: 3, arbitre: true });
    expect(redactions(appel).map((r) => r.modele)).toEqual([
      "claude-sonnet-5-5",
      "claude-sonnet-5-5",
      "claude-sonnet-5-5",
      "claude-opus-5-5",
    ]);
    // Les contrôles par script coûtent 0 $ : aucun agent n'a été appelé.
    expect(appel).toHaveBeenCalledTimes(4);
  });
});

describe("dépense", () => {
  it("ne laisse jamais le plafond dépasser 90 $", async () => {
    const { plafondEffectif } = await charger("client-api.mjs");
    expect(plafondEffectif(undefined)).toBe(90);
    expect(plafondEffectif("500")).toBe(90);
    expect(plafondEffectif("12")).toBe(12);
    expect(() => plafondEffectif("beaucoup")).toThrow();
  });

  it("n'envoie aucun appel qui pourrait dépasser le plafond", async () => {
    const { Compteur, MODELE_SONNET, creerClient } = await charger("client-api.mjs");
    const fetchImpl = vi.fn();
    const appeler = creerClient({
      cles: ["factice"],
      compteur: new Compteur("0.01"),
      fetchImpl,
    });
    await expect(
      appeler({
        modele: MODELE_SONNET,
        effort: "low",
        maxTokens: 8000,
        system: "s",
        contenu: [{ type: "text", text: "t" }],
      }),
    ).rejects.toThrow(/Plafond/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("n'envoie jamais de température", async () => {
    const { corpsRequete } = await charger("client-api.mjs");
    const corps = corpsRequete({ modele: "claude-sonnet-5-5", system: "s", contenu: [] });
    expect(corps).not.toHaveProperty("temperature");
  });
});

describe("plafond cumulé entre runs", () => {
  const jobs = (proposer: string) => [
    {
      steps: [
        { name: "Dépense déjà engagée", conclusion: "success" },
        { name: "Proposer", conclusion: proposer },
      ],
    },
  ];
  const sources = (lireDepense: (id: number) => unknown) => ({
    runCourant: 3,
    lister: () => [1, 2, 3].map((id) => ({ id, status: "completed" })),
    jobs: (id: number) => jobs(id === 2 ? "skipped" : "failure"),
    lireDepense,
  });

  it("additionne les runs passés et soustrait du plafond", async () => {
    const { depenseAnterieure } = await charger("budget.mjs");
    const { plafondRestant } = await charger("client-api.mjs");
    expect(depenseAnterieure(sources(() => ({ total_usd: 12.5 })))).toBe(12.5);
    expect(depenseAnterieure({ ...sources(() => null), lister: () => [] })).toBe(0);
    expect(plafondRestant("90", "12.5")).toBe(77.5);
    expect(() => plafondRestant("90", "90")).toThrow(/Plafond/);
    expect(() => plafondRestant("90", undefined)).toThrow(/inconnue/);
  });

  it("refuse quand une dépense passée est illisible", async () => {
    const { depenseAnterieure } = await charger("budget.mjs");
    expect(() => depenseAnterieure(sources(() => ({})))).toThrow(/illisible/);
    expect(() =>
      depenseAnterieure(
        sources(() => {
          throw new Error("artefact expiré");
        }),
      ),
    ).toThrow(/expiré/);
  });
});

describe("unicité d'ensemble", () => {
  it("rétrograde la fiche nouvelle, jamais celle déjà confirmée", async () => {
    const { retrograder } = await charger("proposer.mjs");
    const etat = (slug: string, confirmee: boolean) => ({
      slug,
      statut: "validee",
      arbitre: false,
      fiche: FICHE_AUDIT,
      ...(confirmee ? { confirmee } : {}),
    });
    const etats = [etat("a-nouvelle", false), etat("z-ancienne", true)];
    expect(retrograder(etats).map((e: { slug: string }) => e.slug)).toEqual(["a-nouvelle"]);
    expect(etats[1]!.statut).toBe("validee");
  });
});

describe("lots", () => {
  it("L0 par défaut, dix fiches de calibration", async () => {
    const { calibration, lotsDemandes } = await charger("lots.mjs");
    expect(lotsDemandes(undefined)).toEqual(["L0"]);
    expect(() => lotsDemandes("L9")).toThrow();
    const fiches = Array.from({ length: 40 }, (_, i) => ({
      slug: `fiche-${String(i).padStart(2, "0")}`,
      module: ["audits", "interventions", "implementations", "ville"][i % 4],
      texteImage: "",
    }));
    expect(calibration(fiches).size).toBe(10);
  });

  it("écarte les doublons redirigés du plan du site", async () => {
    const { slugsDuSitemap } = await charger("pages-publiques.mjs");
    const loc = (s: string) => `<loc>https://axion-ia.com/fr/galerie/${s}</loc>`;
    expect(
      slugsDuSitemap(
        loc("fiche-a") + loc("axion-ia-accompagnement-personnalise-dirigeant-decisions-ia"),
      ),
    ).toEqual(["fiche-a"]);
  });
});
