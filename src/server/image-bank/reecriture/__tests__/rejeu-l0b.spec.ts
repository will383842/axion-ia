// @vitest-environment node
// G9-11 : rejeu des fiches de l'essai réel L0 (refusées), sans aucun appel payant.

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it, vi } from "vitest";

import type { Module } from "../../taxonomy";
import { controlerFiche, type FicheReecrite } from "../controles-fiche";

import { charger } from "./charger-script";
import { CONTEXTE_AUDIT, FICHE_AUDIT } from "./fiches-exemples";

const DOSSIER = path.resolve(
  process.cwd(),
  "src/server/image-bank/reecriture/__tests__/fixtures/l0b",
);
const FICHES = readdirSync(DOSSIER).map((nom) => ({
  slug: nom.replace(/\.json$/, ""),
  fiche: JSON.parse(readFileSync(path.join(DOSSIER, nom), "utf8")) as FicheReecrite,
}));

const moduleDe = (slug: string): Module =>
  (slug.includes("audit-ia") ? "audits" : slug.includes("icone") ? "logo" : "graphique") as Module;
const manquements = (slug: string, fiche: FicheReecrite) =>
  controlerFiche(fiche, { slug, module: moduleDe(slug), villeSlug: null });
const ficheDe = (debut: string) => FICHES.find((f) => f.slug.startsWith(debut))!;

describe("rejeu L0 : la licence et le signe euro", () => {
  it("ne refuse plus au critère 1 la licence « CC BY 4.0 »", () => {
    const licenciees = FICHES.filter((f) => JSON.stringify(f.fiche).includes("CC BY 4.0"));
    expect(FICHES).toHaveLength(10);
    expect(licenciees.length).toBeGreaterThan(0);
    for (const { slug, fiche } of licenciees) {
      const chiffre = manquements(slug, fiche).filter((m) => m.critere === 1 && m.extrait === "4");
      expect(chiffre, slug).toEqual([]);
    }
  });

  it("refuse toujours « € » en demandant « signe euro »", () => {
    const { slug, fiche } = ficheDe("axion-ia-audit-ia-chaos");
    const euro = manquements(slug, fiche).find((m) => m.critere === 1 && m.extrait === "€");
    expect(euro?.message).toContain("signe euro");
  });

  it.each(["490 €", "5 heures", "72 %", "mille euros", "4,9", "CC BY 4.1", "cc by 4.0"])(
    "refuse toujours « %s »",
    (temoin) => {
      const caption = `Une légende avec ${temoin} dedans.`;
      const rates = controlerFiche({ ...FICHE_AUDIT, caption }, CONTEXTE_AUDIT);
      expect(rates.map((m) => m.critere)).toContain(1);
    },
  );
});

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

const texteDe = (r: Requete) => r.contenu.flatMap((b) => b.text ?? []).join("\n");

async function traiter(repondre: (texte: string) => unknown) {
  const { etatNeuf, traiterFiche } = await charger("chaine.mjs");
  const appel = vi.fn(async (requete: Requete) => ({
    texte: JSON.stringify(repondre(texteDe(requete))),
    coutUsd: 0,
  }));
  const etat = await traiterFiche({
    appel,
    page: PAGE,
    image: IMAGE,
    etat: etatNeuf(PAGE),
    acceptees: [],
    anglesPris: [],
    consignePilote: null,
    sauver: () => {},
  });
  const demandes = appel.mock.calls.map(([r]) => r);
  return {
    etat,
    demandes,
    redactions: demandes.filter((r) => texteDe(r).startsWith("Rôle : rédacteur")),
  };
}

describe("correction champ par champ", () => {
  it("ne fusionne que le champ cité et gèle les autres", async () => {
    let tour = 0;
    const { etat, redactions } = await traiter((texte) => {
      if (texte.startsWith("Rôle : rédacteur")) {
        return tour++ === 0
          ? { ...FICHE_AUDIT, caption: "L'audit à 490 € pour tous." }
          : { caption: FICHE_AUDIT.caption, title: "Un titre qui ne doit pas passer" };
      }
      return texte.startsWith("Rôle : pilote")
        ? { validee: true, raisons: [] }
        : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    });
    expect(etat).toMatchObject({ statut: "validee", tours: 2 });
    expect(etat.fiche.caption).toBe(FICHE_AUDIT.caption);
    expect(etat.fiche.title).toBe(FICHE_AUDIT.title);
    expect(texteDe(redactions[1]!)).toContain("seulement ces clés");
    expect(texteDe(redactions[1]!)).toContain(": caption.");
    expect(etat.historique).toHaveLength(2);
    expect(etat.historique[0].retours.length).toBeGreaterThan(0);
  });
});

describe("retours à preuve", () => {
  const SANS_PREUVE = {
    constat: "fait inventé",
    champ: "caption",
    extrait: "une phrase absente de la fiche",
    correction: "",
    ok: false,
  };

  it("marque l'avis sans extrait présent, sans jamais en faire un « ok »", async () => {
    const { validerAvis } = await charger("roles/controleurs.mjs");
    const avis = { ...TOUS_BONS, 8: SANS_PREUVE, 10: { ...SANS_PREUVE, extrait: "L'audit vous" } };
    const resultat = validerAvis("fidelite", { avis }, FICHE_AUDIT);
    expect(resultat.avis[8]).toBe(false);
    const de = (n: number) => resultat.retours.find((r: { critere: number }) => r.critere === n);
    expect(de(8).non_prouve).toBe(true);
    expect(de(10).non_prouve).toBeUndefined();
    const manque = { ...SANS_PREUVE, extrait: "" };
    const seo = validerAvis("seo", { avis: { ...TOUS_BONS, 13: manque } }, FICHE_AUDIT);
    expect(seo.retours[0].non_prouve).toBeUndefined();
  });

  it("redemande une fois, écarte le retour des corrections et saisit l'arbitre", async () => {
    const { etat, demandes, redactions } = await traiter((texte) => {
      if (texte.startsWith("Rôle : rédacteur")) return FICHE_AUDIT;
      return texte.startsWith("Rôle : vérificateur de fidélité")
        ? { avis: { ...TOUS_BONS, 8: SANS_PREUVE } }
        : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    });
    expect(etat).toMatchObject({ statut: "refusee", tours: 1, arbitre: true });
    expect(etat.rates).toContain(8);
    expect(redactions.map((r) => r.modele)).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(texteDe(redactions[1]!)).not.toContain("Critères ratés, à corriger exactement");
    // Par évaluation : un premier avis de fidélité, puis une seule redemande.
    const fidelite = demandes.filter((r) => texteDe(r).startsWith("Rôle : vérificateur"));
    expect(fidelite).toHaveLength(4);
  });

  it("ignore le « ok » de la redemande : pas de validation sans l'arbitre", async () => {
    let avisFidelite = 0;
    const { etat, redactions } = await traiter((texte) => {
      if (texte.startsWith("Rôle : rédacteur")) return FICHE_AUDIT;
      if (texte.startsWith("Rôle : pilote")) return { validee: true, raisons: [] };
      return texte.startsWith("Rôle : vérificateur de fidélité") && avisFidelite++ === 0
        ? { avis: { ...TOUS_BONS, 8: SANS_PREUVE } }
        : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    });
    expect(etat.historique[0].retours).toMatchObject([{ critere: 8, non_prouve: true }]);
    expect(redactions.map((r) => r.modele)).toEqual(["claude-sonnet-5-5", "claude-opus-5-5"]);
    expect(etat).toMatchObject({ statut: "validee", tours: 1, arbitre: true });
  });

  it("rouvre la fiche entière à l'arbitre quand aucun champ cité n'est connu", async () => {
    const inconnu = { ...SANS_PREUVE, champ: "champ inconnu" };
    const { redactions } = await traiter((texte) => {
      if (texte.startsWith("Rôle : rédacteur")) return FICHE_AUDIT;
      return texte.startsWith("Rôle : vérificateur de fidélité")
        ? { avis: { ...TOUS_BONS, 8: inconnu } }
        : { avis: TOUS_BONS, reformulation: "savoir où part le temps" };
    });
    expect(texteDe(redactions[1]!)).toContain("Réécrivez TOUS les textes");
    expect(texteDe(redactions[1]!)).not.toContain("aucune (répondez {})");
  });
});
