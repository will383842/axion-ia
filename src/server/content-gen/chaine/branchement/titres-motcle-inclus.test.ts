import { describe, expect, it } from "vitest";
import { PLAN_COMPLET } from "../../plan-365/plan-complet";
import { TITRES_2027_PRIORITE } from "../../plan-365/titres-2027-donnees";
import { motsSignificatifs } from "../roles/structure-hn";

/**
 * Test de données de la chaîne : deux sujets du plan complet (365 + 200) ne visent pas la même requête.
 * `preControleSujet` compare la FORME des titres ; ce test compare les mots significatifs des `motCle`
 * (même fonction que le stratège) et rougit quand ceux de l'un sont inclus dans ceux de l'autre : « relancer
 * un devis » ⊂ « relancer un devis sans réponse ». Seuls les couples dont au moins un sujet est de la
 * liste 2027 sont jugés (les 365 entre eux relèvent de leurs propres tests). Un mot-clé réduit à un seul
 * mot significatif n'est jamais jugé (trop pauvre : le test `titres-2027.spec.ts` exige déjà 2 mots).
 * Exception = un couple dont les intentions de recherche diffèrent, avec le motif écrit.
 */
const EXCEPTIONS: ReadonlyArray<{ couple: readonly [string, string]; motif: string }> = [
  {
    couple: ["N06", "C345"],
    motif: "compte rendu de réunion en général / de réunion de chantier (secteur BTP)",
  },
  {
    couple: ["N06", "C003"],
    motif: "N06 traite les erreurs à éviter (angle erreurs) ; C003 la rédaction avec l'IA",
  },
  {
    couple: ["N19", "C322"],
    motif:
      "N19 : erreurs de déclaration de TVA avant envoi ; C322 : déclarations URSSAF assistées par l'IA",
  },
  { couple: ["N54", "C448"], motif: "N54 répond à un appel à projets ; C448 en fait la veille" },
  {
    couple: ["N85", "C017"],
    motif: "N85 : réagir à une fuite de données ; C017 : fuite via ChatGPT",
  },
  {
    couple: ["N94", "C428"],
    motif:
      "N94 : pièces d'une déclaration de sinistre ; C428 : sinistres d'une flotte de véhicules",
  },
  {
    couple: ["N99", "C209"],
    motif: "N99 : préparer une assemblée générale ; C209 : rédiger son procès-verbal",
  },
  {
    couple: ["C495", "C109"],
    motif: "C495 : l'IA dans une ETI ; C109 : catalogue de solutions PME et ETI",
  },
  {
    couple: ["C748", "C452"],
    motif:
      "C748 : tâches où l'IA aide une association ; C452 : baromètre de données numériques des associations",
  },
];

const cle = (a: string, b: string) => [a, b].sort().join("|");
const AUTORISES = new Map(EXCEPTIONS.map((e) => [cle(...e.couple), e.motif]));

type Couple = { a: string; b: string; texte: string };

function couplesInclus(
  sujets: ReadonlyArray<{ id: string; motCle: string }>,
  idsListe2027: ReadonlySet<string>,
): Couple[] {
  const m = sujets.map((s) => ({ s, mots: new Set(motsSignificatifs(s.motCle)) }));
  const inclus = (x: Set<string>, y: Set<string>) => x.size >= 2 && [...x].every((w) => y.has(w));
  const sortie: Couple[] = [];
  for (let i = 0; i < m.length; i += 1)
    for (let j = i + 1; j < m.length; j += 1) {
      const p = m[i]!;
      const q = m[j]!;
      if (!idsListe2027.has(p.s.id) && !idsListe2027.has(q.s.id)) continue;
      if (inclus(p.mots, q.mots) || inclus(q.mots, p.mots))
        sortie.push({
          a: p.s.id,
          b: q.s.id,
          texte: `${p.s.id} « ${p.s.motCle} » / ${q.s.id} « ${q.s.motCle} »`,
        });
    }
  return sortie;
}

const IDS_2027: ReadonlySet<string> = new Set(TITRES_2027_PRIORITE.map((s) => s.id));

describe("plan complet (365 + 200) : aucun motCle inclus dans celui d'un autre sujet", () => {
  it("le contrôle rougit : il trouve les couples de l'ancien CSV (N03/C052, N14/C064, N18/E04, C525/C425…)", () => {
    const ancien = [
      { id: "N03", motCle: "relancer un devis" },
      { id: "C052", motCle: "relancer un devis sans réponse" },
      { id: "N14", motCle: "fidéliser ses clients" },
      { id: "C064", motCle: "fidéliser ses clients avec l'IA" },
      { id: "N18", motCle: "notes de frais" },
      { id: "E04", motCle: "automatiser les notes de frais" },
      { id: "C525", motCle: "écart d'inventaire" },
      { id: "C425", motCle: "écarts d'inventaire entrepôt" },
    ];
    const trouves = couplesInclus(ancien, new Set(["N03", "N14", "N18", "C525"])).map((c) =>
      [c.a, c.b].join("/"),
    );
    expect(trouves).toEqual(["N03/C052", "N14/C064", "N18/E04", "C525/C425"]);
  });

  it("aucun couple hors exceptions nommées", () => {
    expect(PLAN_COMPLET).toHaveLength(365 + 200);
    const fautifs = couplesInclus(PLAN_COMPLET, IDS_2027)
      .filter((c) => !AUTORISES.has(cle(c.a, c.b)))
      .map((c) => c.texte);
    expect(fautifs).toEqual([]);
  });

  it("chaque exception est un couple réel du plan, avec un motif écrit (pas d'exception morte)", () => {
    const reels = new Set(couplesInclus(PLAN_COMPLET, IDS_2027).map((c) => cle(c.a, c.b)));
    for (const e of EXCEPTIONS) {
      expect(e.motif.length, e.couple.join("/")).toBeGreaterThan(15);
      expect(reels.has(cle(...e.couple)), `exception morte ${e.couple.join("/")}`).toBe(true);
    }
  });
});
