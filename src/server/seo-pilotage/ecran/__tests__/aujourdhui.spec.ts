import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOGUE_TACHES, construireAujourdhui, type EntreeAujourdhui } from "../aujourdhui";
import { passagesDepuisTravaux } from "../aujourdhui-lecture";

const MAINTENANT = "2026-12-04T10:00:00.000Z";
const sain: EntreeAujourdhui = {
  maintenant: MAINTENANT,
  source: {
    etat: "disponible",
    donneesJusquAu: "2026-12-02",
    explication: "Les données arrivent.",
  },
  changements: [],
  propositions: 0,
  majArticles: "eteint",
  taches: [],
  indexation: { total: 3, parCouverture: [], parType: [], canoniquesDivergentes: [], enrichis: [] },
  depenses: [{ fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 10 }],
};

describe("construireAujourdhui", () => {
  it("catalogue : toutes les tâches de la file sont décrites, sans doublon", () => {
    const worker = readFileSync(
      resolve(__dirname, "../../../queue/workers/seo-pilotage-worker.ts"),
      "utf8",
    );
    const liste = worker.slice(
      worker.indexOf("TACHES_SEO_PILOTAGE = ["),
      worker.indexOf("] as const"),
    );
    const noms = [...liste.matchAll(/^\s*"([a-z-]+)",/gm)].map((m) => m[1]);
    expect(noms.length).toBeGreaterThan(20);
    expect(CATALOGUE_TACHES.map((t) => t.cle).sort()).toEqual([...noms].sort());
  });

  it("tout va bien : bilan calme, rien d'inventé", () => {
    const v = construireAujourdhui(sain);
    expect(v.bilan).toBe("calme");
    expect(v.problemes).toEqual([]);
    expect(v.nonVerifie).toEqual([]);
    expect(v.faits).toEqual({ etat: "ok", lignes: [] });
  });

  it("source illisible : jamais un zéro ni « tout va bien », une phrase qui le dit", () => {
    const v = construireAujourdhui({
      ...sain,
      source: null,
      changements: null,
      propositions: null,
      majArticles: null,
      taches: null,
      indexation: null,
      depenses: null,
    });
    expect(v.bilan).toBe("verification_incomplete");
    expect(v.phraseBilan).not.toMatch(/Tout va bien/);
    expect(v.faits.etat).toBe("indisponible");
    expect(v.aValider.etat).toBe("indisponible");
    expect(v.taches.etat).toBe("indisponible");
    expect(v.nonVerifie.length).toBe(7);
    expect(v.problemes).toEqual([]);
  });

  it("changements : 7 jours seulement, annulation seulement si elle existe encore", () => {
    const v = construireAujourdhui({
      ...sain,
      changements: [
        {
          id: "a",
          page: "/fr/x",
          champ: "metaTitle",
          etat: "appliquee",
          appliqueeLe: "2026-12-03T08:00:00.000Z",
        },
        {
          id: "b",
          page: "/fr/y",
          champ: "body",
          etat: "annulee",
          appliqueeLe: "2026-12-01T08:00:00.000Z",
        },
        {
          id: "c",
          page: "/fr/z",
          champ: "metaTitle",
          etat: "mesuree",
          appliqueeLe: "2026-11-20T08:00:00.000Z",
        },
      ],
    });
    if (v.faits.etat !== "ok") throw new Error("attendu ok");
    expect(v.faits.lignes.map((l) => l.id)).toEqual(["a", "b"]);
    expect(v.faits.lignes[0]?.champ).toBe("Titre dans Google");
    expect(v.faits.lignes[0]?.annulation?.onglet).toBe("en_mesure");
    expect(v.faits.lignes[1]?.annulation).toBeNull();
  });

  it("propositions à valider : liens directs, accord singulier/pluriel", () => {
    const v = construireAujourdhui({ ...sain, propositions: 1, majArticles: 3 });
    if (v.aValider.etat !== "ok") throw new Error("attendu ok");
    expect(v.aValider.lignes.map((l) => l.lien.onglet)).toEqual(["propositions", "propositions"]);
    expect(v.aValider.lignes[0]?.phrase).toContain("1 texte proposé attend");
    expect(v.aValider.lignes[1]?.phrase).toContain("3 mises à jour d'articles attendent");
  });

  it("données en retard et absentes : problème avec quoi faire", () => {
    const retard = construireAujourdhui({
      ...sain,
      source: {
        etat: "en_retard",
        donneesJusquAu: "2026-11-20",
        explication: "Dernières données reçues il y a 14 jours.",
      },
    });
    expect(retard.bilan).toBe("probleme");
    expect(retard.problemes[0]?.id).toBe("donnees-en-retard");
    expect(retard.problemes[0]?.quoiFaire).toBeTruthy();
    const absentes = construireAujourdhui({
      ...sain,
      source: { etat: "indisponible", donneesJusquAu: null, explication: "Aucun import." },
    });
    expect(absentes.problemes[0]?.id).toBe("donnees-absentes");
  });

  it("tâche en échec récent, tâche quotidienne arrêtée depuis plus de 2 jours, tâche éteinte", () => {
    const v = construireAujourdhui({
      ...sain,
      taches: [
        {
          cle: "recalcul",
          dernier: { quand: "2026-12-03T05:00:00.000Z", issue: "echec", motif: null },
        },
        { cle: "hote", dernier: { quand: "2026-12-01T05:00:00.000Z", issue: "fait", motif: null } },
        {
          cle: "exploration-dossiers",
          dernier: { quand: "2026-11-24T05:00:00.000Z", issue: "fait", motif: null },
        },
        {
          cle: "liens",
          dernier: {
            quand: "2026-12-03T05:00:00.000Z",
            issue: "saute",
            motif: "interrupteur_eteint",
          },
        },
        {
          cle: "exploration",
          dernier: { quand: "2026-12-03T05:00:00.000Z", issue: "fait", motif: null },
        },
      ],
    });
    expect(v.problemes.map((p) => p.id).sort()).toEqual(["arret-hote", "echec-recalcul"]);
    if (v.taches.etat !== "ok") throw new Error("attendu ok");
    const par = (c: string) => v.taches.etat === "ok" && v.taches.lignes.find((l) => l.cle === c);
    expect(par("liens")).toMatchObject({
      etat: "eteinte",
      phrase: "Éteinte : elle ne tourne pas.",
    });
    expect(par("exploration")).toMatchObject({ etat: "fait" });
    // Tâche hebdomadaire : un vieux passage n'est pas un arrêt.
    expect(par("exploration-dossiers")).toMatchObject({ etat: "fait" });
    // Sans trace : « inconnu », jamais « éteinte ».
    expect(par("purge")).toMatchObject({ etat: "inconnu" });
  });

  it("pages importantes absentes de Google : seulement les types importants", () => {
    const v = construireAujourdhui({
      ...sain,
      indexation: {
        total: 10,
        parCouverture: [
          { cle: "explore_non_indexe", nombre: 3, exemples: ["/fr/tarifs", "/fr/galerie/a"] },
        ],
        parType: [
          { type: "offre", total: 4, nonIndexees: 2 },
          { type: "galerie", total: 4, nonIndexees: 5 },
        ],
        canoniquesDivergentes: [],
        enrichis: null,
      },
    });
    const p = v.problemes.find((x) => x.id === "pages-non-indexees");
    expect(p?.titre).toContain("2 pages importantes sont absentes de Google");
    expect(p?.lien?.onglet).toBe("indexation");
  });

  it("dépense : seuil à 80 %, plafond atteint à 100 %, plafond nul ignoré", () => {
    const v = construireAujourdhui({
      ...sain,
      depenses: [
        { fournisseur: "anthropic", plafondUsd: 100, depenseUsd: 85 },
        { fournisseur: "openai", plafondUsd: 50, depenseUsd: 50 },
        { fournisseur: "unsplash", plafondUsd: 0, depenseUsd: 0 },
        { fournisseur: "perplexity", plafondUsd: 100, depenseUsd: 79 },
      ],
    });
    expect(v.problemes.map((p) => p.id)).toEqual(["depense-anthropic", "depense-openai"]);
    expect(v.problemes[0]?.titre).toContain("85 %");
    expect(v.problemes[1]?.titre).toContain("plafond du mois est atteint");
  });
});

describe("passagesDepuisTravaux", () => {
  it("garde le plus récent par tâche, lit le motif, ignore les tâches inconnues", () => {
    const t = (n: number) => Date.parse("2026-12-03T00:00:00Z") + n * 1000;
    const r = passagesDepuisTravaux(
      [
        { name: "hote", finishedOn: t(1), returnvalue: { issue: "fait" } },
        {
          name: "hote",
          finishedOn: t(5),
          returnvalue: { issue: "saute", motif: "interrupteur_eteint" },
        },
        { name: "x", finishedOn: t(9), returnvalue: { issue: "ignoree" } },
        { name: "sondes", finishedOn: undefined, returnvalue: { issue: "fait" } },
      ],
      [{ name: "recalcul", finishedOn: t(3) }],
    );
    expect(r.find((x) => x.cle === "hote")?.dernier).toMatchObject({
      issue: "saute",
      motif: "interrupteur_eteint",
    });
    expect(r.find((x) => x.cle === "recalcul")?.dernier?.issue).toBe("echec");
    expect(r.find((x) => x.cle === "x")).toBeUndefined();
    expect(r.find((x) => x.cle === "sondes")).toBeUndefined();
  });
});

describe("P-mesure-2 : cadence des apparences affichée", () => {
  const ligne = (e: EntreeAujourdhui) => {
    const v = construireAujourdhui(e);
    if (v.taches.etat !== "ok") throw new Error("tâches attendues");
    return v.taches.lignes.find((l) => l.cle === "apparences-gsc")!;
  };
  it("chaque mardi sans l'archive, chaque jour avec", () => {
    expect(ligne(sain).cadence).toBe("chaque mardi");
    expect(ligne({ ...sain, apparencesQuotidiennes: true }).cadence).toBe("chaque jour");
  });
  it("avec l'archive, un arrêt de plusieurs jours est signalé", () => {
    const e: EntreeAujourdhui = {
      ...sain,
      taches: [
        {
          cle: "apparences-gsc",
          dernier: { quand: "2026-11-28T07:27:00.000Z", issue: "fait", motif: null },
        },
      ],
    };
    const ids = (x: EntreeAujourdhui) => construireAujourdhui(x).problemes.map((p) => p.id);
    expect(ids(e)).not.toContain("arret-apparences-gsc");
    expect(ids({ ...e, apparencesQuotidiennes: true })).toContain("arret-apparences-gsc");
  });
});
