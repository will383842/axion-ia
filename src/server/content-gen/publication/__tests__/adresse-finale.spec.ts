/** Adresse finale : une seule fonction pour l'approbation, la correction et le worker. */
import { describe, expect, it } from "vitest";
import {
  CLE_ADRESSE_CORRIGEE,
  adresseFinale,
  garderAdresseCorrigee,
  refusDePublication,
} from "../adresse-finale";
import { corrigerPassage } from "../corriger-passage";
import { fusionnerRetouche } from "../chargement-retouches";
import { fusionnerRemplacement } from "../../depot/remplacement";

const MOT_CLE = "Quelle formation IA éligible au CPF choisir ?";
const PUBLIEE = "quelle-formation-ia-eligible-cpf-choisir";
const sortie = (plus: Record<string, unknown> = {}) => ({
  title: "Un titre",
  slug: "formation-ia-en-entreprise",
  bodyHtml: "<p>Vu.</p>",
  ...plus,
});
const job = (
  outputJsonRaw: unknown = sortie(),
  inputPayload: unknown = { primaryKeyword: MOT_CLE },
) => ({
  id: "cmb7q2x9p0001l508h3kd9abc",
  contentType: "blog_from_title",
  inputPayload,
  outputJsonRaw,
});

function corriger(avant: Record<string, unknown>, ancien: string, nouveau: string) {
  const r = corrigerPassage(avant, ancien, nouveau, undefined, {}, adresseFinale(job(avant)));
  if (!r.ok) throw new Error(r.message);
  return r.sortie;
}

describe("adresse finale", () => {
  it("vient du mot-clé, et son interdit est refusé en citant l'adresse", () => {
    expect(adresseFinale(job())).toBe(PUBLIEE);
    expect(refusDePublication(job())).toContain(`« ${PUBLIEE} »`);
  });

  it("l'adresse citée se corrige dans « Corriger un passage », et le refus tombe", () => {
    const apres = corriger(sortie(), PUBLIEE, "Formation IA en entreprise");
    expect(adresseFinale(job(apres))).toBe("formation-ia-en-entreprise");
    expect(refusDePublication(job(apres))).toBeNull();
  });

  it("corriger seulement le mot fautif de l'adresse suffit", () => {
    const apres = corriger(sortie({ slug: "formation-cpf" }), "eligible-cpf-", "");
    expect(apres["slug"]).toBe("quelle-formation-ia-choisir");
    expect(refusDePublication(job(apres))).toBeNull();
  });

  it("une correction du texte ne marque pas l'adresse", () => {
    const apres = corriger(sortie(), "Vu.", "Lu.");
    expect(apres).not.toHaveProperty(CLE_ADRESSE_CORRIGEE);
    expect(adresseFinale(job(apres))).toBe(PUBLIEE);
  });

  it("mise à jour d'un article en ligne : aucune adresse nouvelle", () => {
    const avant = job(sortie(), { primaryKeyword: MOT_CLE, refreshArticleId: "a1" });
    expect(adresseFinale(avant)).toBeNull();
    expect(refusDePublication(avant)).toBeNull();
  });

  it("marque mal formée : ignorée", () => {
    for (const v of ["Pas Propre", "", 3, { a: 1 }]) {
      expect(adresseFinale(job(sortie({ [CLE_ADRESSE_CORRIGEE]: v })))).toBe(PUBLIEE);
    }
  });
});

describe("la marque survit aux autres écritures, et ne vient jamais d'un modèle", () => {
  const corrigee = () => corriger(sortie(), PUBLIEE, "Mon adresse");

  it("réécriture par un modèle", () => {
    const neuve = sortie({ [CLE_ADRESSE_CORRIGEE]: "adresse-du-modele" });
    expect(garderAdresseCorrigee(neuve, sortie())).not.toHaveProperty(CLE_ADRESSE_CORRIGEE);
    expect(garderAdresseCorrigee(neuve, null)).not.toHaveProperty(CLE_ADRESSE_CORRIGEE);
    expect(adresseFinale(job(garderAdresseCorrigee(neuve, corrigee())))).toBe("mon-adresse");
  });

  it("retouche chargée, dépôt remplacé", () => {
    const { fusion } = fusionnerRetouche(corrigee(), {
      id: "r1",
      verdict: "RETOUCHE",
      texte_corrige: "<p>Neuf.</p>",
    });
    expect(adresseFinale(job(fusion))).toBe("mon-adresse");
    const r = fusionnerRemplacement(corrigee(), sortie(), "2026-12-27T00:00:00.000Z");
    expect(adresseFinale(job(r.sortie))).toBe("mon-adresse");
  });
});
