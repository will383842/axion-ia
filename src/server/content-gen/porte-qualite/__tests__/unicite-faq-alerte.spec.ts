import { describe, expect, it } from "vitest";
import { evaluerB06, ID_FAQ_NON_COMPAREE } from "../criteres/unicite";
import { penaliteProximite } from "../semantique";
import { REGLAGES_PAR_DEFAUT as R } from "../reglages";
import { contenuValide, contexteValide } from "./fixtures";

const x = (voisins: Array<{ type: string; cosinus: number }>) =>
  contexteValide({
    voisinsSemantiques: {
      etat: "disponible",
      valeur: voisins.map((v, i) => ({
        id: `v${i}`,
        type: v.type,
        url: null,
        etat: "publie" as const,
        cosinus: v.cosinus,
      })),
    },
  } as never);

describe("B06 : voisins de type FAQ (seuil non calibré)", () => {
  it("une FAQ au-dessus du seuil de blocage : alerte seulement, jamais d'échec", () => {
    const r = evaluerB06(contenuValide(), x([{ type: "faq", cosinus: 0.95 }]), R);
    expect(r.statut).toBe("ok");
    expect(r.preuves.join(" ")).toContain("Alerte");
  });
  it("un article au même cosinus bloque toujours", () => {
    expect(evaluerB06(contenuValide(), x([{ type: "article", cosinus: 0.95 }]), R).statut).toBe(
      "echec",
    );
  });
  it("FAQ très proche + article sain : ok ; FAQ + article proche : échec sur l'article", () => {
    expect(
      evaluerB06(
        contenuValide(),
        x([
          { type: "faq", cosinus: 0.99 },
          { type: "article", cosinus: 0.5 },
        ]),
        R,
      ).statut,
    ).toBe("ok");
    expect(
      evaluerB06(
        contenuValide(),
        x([
          { type: "faq", cosinus: 0.99 },
          { type: "article", cosinus: 0.9 },
        ]),
        R,
      ).statut,
    ).toBe("echec");
  });
  it("penaliteProximite(0.5) vaut 0 avec les réglages de test (sous le seuil d'alerte)", () => {
    expect(penaliteProximite(0.5, R)).toBe(0);
  });
});

describe("B06 : ligne « FAQ non comparée » jamais masquée", () => {
  const faqAbsente = { id: ID_FAQ_NON_COMPAREE, type: "faq", cosinus: 0 };
  const avec = (voisins: Array<{ type: string; cosinus: number }>) =>
    contexteValide({
      voisinsSemantiques: {
        etat: "disponible",
        valeur: [
          ...voisins.map((v, i) => ({
            id: `v${i}`,
            type: v.type,
            url: null,
            etat: "publie" as const,
            cosinus: v.cosinus,
          })),
          { ...faqAbsente, url: null, etat: "publie" as const },
        ],
      },
    } as never);
  it("présente avec un premier voisin sain, en alerte et en échec", () => {
    for (const cos of [0.3, 0.8, 0.95]) {
      const r = evaluerB06(contenuValide(), avec([{ type: "article", cosinus: cos }]), R);
      expect(r.preuves.join(" ")).toContain("FAQ non comparée");
    }
  });
  it("seule dans la liste : ok, avec sa ligne", () => {
    const r = evaluerB06(contenuValide(), avec([]), R);
    expect(r.statut).toBe("ok");
    expect(r.preuves.join(" ")).toContain("FAQ non comparée");
  });
  it("absente de la liste : aucune ligne", () => {
    const r = evaluerB06(contenuValide(), x([{ type: "article", cosinus: 0.3 }]), R);
    expect(r.preuves.join(" ")).not.toContain("FAQ non comparée");
  });
});
