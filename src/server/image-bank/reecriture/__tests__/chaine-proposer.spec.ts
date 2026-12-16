// @vitest-environment node
// G9-11, PR-3 : la phase « proposer » sans aucun appel réel (API factice).

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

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

describe("cumul reporté de run en run", () => {
  const jobs = () => [
    {
      steps: [
        { name: "Dépense déjà engagée", conclusion: "success" },
        { name: "Proposer", conclusion: "success" },
      ],
    },
  ];
  const runs =
    (...statuts: string[]) =>
    () =>
      statuts.map((status, i) => ({ id: i + 1, status }));

  it("vaut zéro sans run précédent et refuse un run en cours", async () => {
    const { depenseAnterieure } = await charger("budget.mjs");
    const base = { runCourant: 2, jobs, lireDepense: () => ({ total_usd: 1 }) };
    expect(depenseAnterieure({ ...base, lister: runs() })).toBe(0);
    expect(depenseAnterieure({ ...base, lister: runs("queued", "in_progress") })).toBe(0);
    expect(() => depenseAnterieure({ ...base, lister: runs("in_progress") })).toThrow(/en cours/);
  });

  it("s'arrête au premier cumul reporté, sans relire un artefact expiré", async () => {
    const { depenseAnterieure } = await charger("budget.mjs");
    const lireDepense = (id: number) => {
      if (id === 1) throw new Error("artefact expiré");
      return id === 2 ? { total_usd: 3, anterieur_usd: 10 } : { total_usd: 2 };
    };
    const lister = runs("completed", "completed", "completed");
    expect(depenseAnterieure({ runCourant: 9, lister, jobs, lireDepense })).toBe(15);
  });

  it("lit l'annotation d'un ANCIEN run dont l'artefact a expiré, sinon refuse", async () => {
    const { TITRE_ANNOTATION, lireAvecRepli } = await charger("budget.mjs");
    const expire = () => {
      throw new Error("artefact expiré");
    };
    const depense = { total_usd: 4, anterieur_usd: 6 };
    expect(
      lireAvecRepli(expire, () => [{ title: TITRE_ANNOTATION, message: JSON.stringify(depense) }]),
    ).toEqual(depense);
    expect(() => lireAvecRepli(expire, () => [])).toThrow(/expiré/);
  });

  it("n'écrit plus aucune annotation de dépense et chiffre la dépense", async () => {
    const budget = await charger("budget.mjs");
    expect(budget.annotationDepense).toBeUndefined();
    const depense = { total_usd: 4.25, appels: 3, anterieur_usd: 6 };
    const chiffre = budget.chiffrerDepense(depense, "cle-de-test");
    expect(chiffre).not.toMatch(/4\.25|total_usd/);
    expect(budget.dechiffrerDepense(chiffre, "cle-de-test")).toEqual(depense);
    expect(() => budget.dechiffrerDepense(chiffre, "autre-cle")).toThrow();
    expect(() => budget.chiffrerDepense(depense, "")).toThrow(/absente/);
  });

  it("aucun montant dans le tableau ni dans le résumé publiés", async () => {
    const { construireTableau, resume } = await charger("tableau.mjs");
    const tableau = construireTableau([
      { slug: "a", lot: "L0", statut: "validee", tours: 1, rates: [], cout_usd: 1.23 },
    ]);
    const texte = `${JSON.stringify(tableau)}\n${resume(tableau)}`;
    expect(texte).not.toMatch(/usd|1\.23|\$|Dépense/i);
  });

  it("le compteur conserve le cumul reporté", async () => {
    const { Compteur } = await charger("client-api.mjs");
    const dossier = mkdtempSync(path.join(tmpdir(), "depense-"));
    const fichier = path.join(dossier, "depense.json");
    writeFileSync(fichier, JSON.stringify({ total_usd: 0, appels: 0, anterieur_usd: 7 }));
    new Compteur("90", fichier).solder(0, 2);
    expect(JSON.parse(readFileSync(fichier, "utf8"))).toEqual({
      total_usd: 2,
      appels: 1,
      anterieur_usd: 7,
    });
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
