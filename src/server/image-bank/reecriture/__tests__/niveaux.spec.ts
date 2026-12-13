// @vitest-environment node
// G9-11 : deux niveaux de défaut (bloquant, avertissement). Aucun appel réel.

import { describe, expect, it, vi } from "vitest";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT, FICHE_DESORDRE } from "./fiches-exemples";

const PAGE = {
  ...CONTEXTE_AUDIT,
  lot: "LP",
  lieu: "",
  texteImage: "",
  actuel: { title: "ancien titre" },
};
const TOUS_BONS = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [i + 1, { ok: true }]));

/** Un reproche prouvé : l'extrait figure dans la légende. */
const reproche = (classement: object) => ({
  ok: false,
  constat: "à revoir",
  champ: "caption",
  extrait: "Ce que l'audit vous remet",
  correction: "",
  ...classement,
});

const PHRASE_LONGUE = `${Array.from({ length: 25 }, () => "mot").join(" ")}.`;

interface Requete {
  contenu: Array<{ text?: string }>;
}

async function traiter({
  fiche = FICHE_AUDIT,
  fidelite = {},
  pilote = { validee: true } as object,
} = {}) {
  const { etatNeuf, traiterFiche } = await charger("chaine.mjs");
  const appel = vi.fn(async ({ contenu }: Requete) => {
    const texte = contenu.flatMap((b) => b.text ?? []).join("\n");
    const reponse = texte.startsWith("Rôle : rédacteur")
      ? fiche
      : texte.startsWith("Rôle : pilote")
        ? pilote
        : texte.startsWith("Rôle : vérificateur de fidélité")
          ? { avis: { ...TOUS_BONS, ...fidelite } }
          : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    return { texte: JSON.stringify(reponse), coutUsd: 0 };
  });
  const etat = await traiterFiche({
    appel,
    page: PAGE,
    image: { type: "image" },
    etat: etatNeuf(PAGE),
    acceptees: [],
    anglesPris: [],
    consignePilote: null,
    sauver: () => {},
  });
  const textes = appel.mock.calls.map(([r]) => r.contenu.flatMap((b) => b.text ?? []).join("\n"));
  return { etat, textes };
}

describe("avertissements", () => {
  it.each([
    ["un contrôleur", { fidelite: { 8: reproche({ bloquant: false }) } }, 8],
    ["le script", { fiche: { ...FICHE_AUDIT, caption: PHRASE_LONGUE } }, 23],
    ["le pilote", { pilote: { validee: false, criteres: [31], bloquant: false } }, 31],
  ])("de %s : corrigés pendant les tours, puis la fiche est validée", async (_, cas, critere) => {
    const { etat, textes } = await traiter(cas);
    expect(etat).toMatchObject({ statut: "validee", tours: 3, arbitre: false, rates: [] });
    expect(etat.avertissements).toMatchObject([{ critere }]);
    const redactions = textes.filter((t) => t.startsWith("Rôle : rédacteur"));
    expect(redactions).toHaveLength(3);
    expect(redactions[1]).toContain("Critères ratés, à corriger exactement");
    // Les contrôleurs ont bien jugé la fiche.
    expect(textes.some((t) => t.startsWith("Rôle : vérificateur de fidélité"))).toBe(true);
  });

  it.each([
    ["non classé", { 8: reproche({}) }],
    ["classé bloquant", { 8: reproche({ bloquant: true }) }],
    ["de promesse, même déclassé", { 2: reproche({ bloquant: false }) }],
  ])("un reproche %s refuse la fiche", async (_, fidelite) => {
    const { etat } = await traiter({ fidelite });
    expect(etat).toMatchObject({ statut: "refusee", arbitre: true });
  });

  it("un refus du pilote non classé reste bloquant", async () => {
    const { etat } = await traiter({ pilote: { validee: false, criteres: [31] } });
    expect(etat.statut).toBe("refusee");
  });

  it("sont visibles dans tableau.md et apercu.md", async () => {
    const { apercu, construireTableau, resume } = await charger("tableau.mjs");
    const etat = {
      slug: "fiche",
      lot: "L0",
      statut: "validee",
      tours: 3,
      arbitre: false,
      rates: [],
      cout_usd: 0,
      fiche: FICHE_AUDIT,
      avertissements: [{ critere: 23, champ: "caption", raison: "phrase de 25 mots" }],
    };
    const ligne = "- critère 23, caption : phrase de 25 mots";
    expect(resume(construireTableau([etat], null))).toContain(ligne);
    expect(apercu([etat], null)).toContain(ligne);
  });
});

describe("publication par paquets", () => {
  const entree = (slug: string, fiche = FICHE_AUDIT) => ({
    slug,
    module: "audits",
    villeSlug: null,
    fiche,
  });
  const fautive = entree("fautive", { ...FICHE_DESORDRE, caption: "L'audit à 490 € pour tous." });

  it("une fiche refusée ne bloque aucune autre", async () => {
    const { preparer } = await charger("controler.mjs");
    const avertir = vi.fn();
    const lot = [fautive, entree("saine")];
    const slugs = (retenues: Array<{ slug: string }>) => retenues.map((v) => v.slug);
    expect(slugs(preparer(lot, [], avertir))).toEqual(["saine"]);
    expect(slugs(preparer(lot, ["fautive", "saine"], avertir))).toEqual(["saine"]);
    expect(avertir.mock.calls.flat().join("\n")).toContain("fautive");
    expect(() => preparer(lot, ["fautive"], avertir)).toThrow(/Aucune fiche à appliquer/);
  });

  it("une fiche avec un simple avertissement est publiée", async () => {
    const { preparer } = await charger("controler.mjs");
    const avertie = entree("avertie", { ...FICHE_AUDIT, caption: PHRASE_LONGUE });
    expect(preparer([avertie])).toHaveLength(1);
  });

  it("la liste des validées ne porte aucune fiche refusée", async () => {
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");
    const { ecrireJson } = await charger("commun.mjs");
    const { ecrireTableau, fichierProposition } = await charger("tableau.mjs");
    const dossier = mkdtempSync(path.join(tmpdir(), "paquet-"));
    for (const [slug, statut] of [
      ["a", "refusee"],
      ["b", "validee"],
    ]) {
      const etat = {
        slug,
        lot: "L0",
        statut,
        tours: 1,
        rates: [],
        cout_usd: 0,
        fiche: FICHE_AUDIT,
      };
      ecrireJson(fichierProposition(dossier, "L0", slug), etat);
    }
    ecrireTableau(dossier);
    const validees = JSON.parse(readFileSync(path.join(dossier, "fiches-validees.json"), "utf8"));
    expect(validees.map((v: { slug: string }) => v.slug)).toEqual(["b"]);
  });
});
