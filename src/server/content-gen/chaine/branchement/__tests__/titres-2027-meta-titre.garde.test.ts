/**
 * TEST DE GARDE (règle de titre unique, PR-1) : pour CHAQUE entrée de la liste prioritaire 2027, le
 * metaTitle que le code déduit de la question est soit `null` (la porte retient : « metaTitle à
 * rédiger »), soit une UNITÉ ENTIÈRE de 38 à 45 caractères : la question entière, ou son préfixe exact
 * avant « : », « — » ou « – ». Jamais une coupe.
 *
 * Les contrôles du H1 et de la part de questions sont désactivés tant que le CSV V2 (colonnes
 * `meta_titre` / `realisation_ids`) n'est pas là : le CSV actuel compte 142 H1 au-dessus de 70
 * caractères et ne doit pas rougir la CI d'ici là.
 */
import { describe, expect, it } from "vitest";
import { ensureArticleMetaTitle } from "@/lib/seo";
import { TITRES_2027_PRIORITE } from "../../../plan-365/titres-2027-donnees";
import {
  MOTS_OUTILS_FIN,
  extraireUniteEntiere,
  PART_MAX_QUESTIONS,
  partDeQuestions,
  verifierH1,
  verifierMetaTitre,
} from "../../../shared/titre-unique";
import { choisirMetaTitre, metaTitleDepuisQuestion } from "../adaptateurs";

/** Copie de `src/lib/seo.ts` l.493-499 (rendu du <title> d'un article) : marque posée si elle tient dans 60. */
function titreRendu(mt: string): string {
  const e = ensureArticleMetaTitle(mt, mt);
  return /Axion[-\s]IA/i.test(e) ? e : e.length + 15 <= 60 ? `${e} · Axion-IA.com` : e;
}

/** Part minimale de questions qui donnent une unité entière. Mesuré le 21/12 : 1 sur 101 (≈ 1 %) ; seuil à 0,5 % = au moins 1 : une régression à zéro rougit au lieu de passer en silence. */
const PART_MIN_NON_NULLS = 0.005;

const sujets = TITRES_2027_PRIORITE;
const csvV2 = sujets.some((s) => s.metaTitre !== undefined);

describe("liste prioritaire 2027 : metaTitle jamais coupé", () => {
  it("la liste est chargée (au moins une entrée, pas un compte figé)", () => {
    expect(sujets.length).toBeGreaterThan(0);
  });

  it("une part minimale de questions donne une unité entière (le contrôle ci-dessous n'est pas vide)", () => {
    const nonNuls = sujets.filter((s) => metaTitleDepuisQuestion(s.question) !== null).length;
    expect(nonNuls / sujets.length).toBeGreaterThanOrEqual(PART_MIN_NON_NULLS);
  });

  it("3 questions connues : 2 unités entières, 1 null (trop courte)", () => {
    expect(
      metaTitleDepuisQuestion("Réduire vos délais de paiement clients : méthode en 5 étapes"),
    ).toBe("Réduire vos délais de paiement clients");
    expect(metaTitleDepuisQuestion("Réduire les erreurs de facturation avec l'IA")).toBe(
      "Réduire les erreurs de facturation avec l'IA",
    );
    expect(metaTitleDepuisQuestion("Comment former vos équipes ?")).toBeNull();
  });

  it.each(sujets.map((s) => [s.id, s] as const))(
    "%s : metaTitleDepuisQuestion = null ou unité entière de 38 à 45",
    (_id, s) => {
      const r = metaTitleDepuisQuestion(s.question);
      if (r === null) {
        // Un null n'est accepté que si la question n'a vraiment aucune unité valide.
        expect(extraireUniteEntiere(s.question)).toBeNull();
        return;
      }
      expect(r.length).toBeGreaterThanOrEqual(38);
      expect(r.length).toBeLessThanOrEqual(45);
      expect(s.question.startsWith(r)).toBe(true);
      const suite = s.question.slice(r.length).replace(/\s+/g, "");
      expect(suite === "" || /^(:|—|–)/.test(suite)).toBe(true);
      const dernier = r
        .toLowerCase()
        .replace(/[\s.,;:!?]+$/u, "")
        .split(/\s+/)
        .pop()!;
      expect(MOTS_OUTILS_FIN.has(dernier)).toBe(false);
      expect(r).not.toMatch(/…|\.\.\./);
    },
  );

  it.each(sujets.map((s) => [s.id, s] as const))(
    "%s : choisirMetaTitre sans brief ni CSV = le résultat ci-dessus",
    (_id, s) => {
      const c = choisirMetaTitre({ question: s.question, motCle: s.motCle });
      const attendu = metaTitleDepuisQuestion(s.question);
      expect(c.metaTitle).toBe(attendu);
      expect(c.source).toBe(attendu === null ? "aucune" : "question");
    },
  );

  it.each(sujets.map((s) => [s.id, s] as const))(
    "%s : le titre rendu porte la marque et tient en 60 caractères",
    (_id, s) => {
      const candidats = [metaTitleDepuisQuestion(s.question), s.metaTitre ?? null].filter(
        (x): x is string => x !== null,
      );
      for (const mt of candidats) {
        const rendu = titreRendu(mt);
        expect(rendu).toContain("Axion-IA.com");
        expect(rendu.length).toBeLessThanOrEqual(60);
      }
    },
  );

  it("CSV V2 : si une entrée a metaTitre, toutes l'ont, et chacune est sans défaut", () => {
    if (!csvV2) return;
    for (const s of sujets) {
      expect(s.metaTitre, `${s.id} sans metaTitre`).toBeTruthy();
      expect(verifierMetaTitre(s.metaTitre, { motCle: s.motCle }), s.id).toEqual([]);
    }
  });

  it.skipIf(!csvV2)("CSV V2 : chaque H1 est de 45 à 70 caractères, sans défaut", () => {
    for (const s of sujets) expect(verifierH1(s.question), s.id).toEqual([]);
  });

  it.skipIf(!csvV2)("CSV V2 : au plus 40 % des titres sont des questions", () => {
    expect(partDeQuestions(sujets.map((s) => s.question))).toBeLessThanOrEqual(PART_MAX_QUESTIONS);
  });
});
