/** AUD-L21a : les chiffres France Num de la page baromètre sont ceux du registre vérifié. */
import { describe, expect, it } from "vitest";
import { CHIFFRES_PUBLICS } from "@/content/chiffres-publics";
import { BAROMETRE_REPONSE, CHIFFRES_CLES, EVOLUTION } from "../donnees";

function entree(id: string) {
  const c = CHIFFRES_PUBLICS.find((x) => x.id === id);
  if (!c) throw new Error(`entrée absente du registre : ${id}`);
  return c;
}

/** Valeur 2026 d'une ligne du tableau d'évolution. */
function en2026(libelle: string): string | undefined {
  const colonne = EVOLUTION.entetes.indexOf("2026");
  return EVOLUTION.lignes.find((l) => l[0]?.startsWith(libelle))?.[colonne];
}

describe("baromètre 2027 et registre des chiffres publics", () => {
  const tpePme = entree("francenum-ia-tpe-pme-2026");
  const pme = entree("francenum-ia-pme-2026");
  const valeurTpePme = `${tpePme.valeur} ${tpePme.unite}`;
  const valeurPme = `${pme.valeur} ${pme.unite}`;

  it("TPE et PME : même valeur et même année", () => {
    expect(tpePme.annee).toBe(2026);
    expect(en2026("TPE et PME")).toBe(valeurTpePme);
    expect(CHIFFRES_CLES[0]?.valeur).toBe(valeurTpePme);
    expect(CHIFFRES_CLES[0]?.phrase).toContain(`en ${tpePme.annee}`);
    expect(BAROMETRE_REPONSE).toContain(
      `En ${tpePme.annee}, ${valeurTpePme} des TPE et PME françaises`,
    );
  });

  it("PME seules : même valeur et même année", () => {
    expect(pme.annee).toBe(2026);
    expect(en2026("PME (")).toBe(valeurPme);
    expect(CHIFFRES_CLES[1]?.phrase).toContain(`En ${pme.annee}`);
    expect(CHIFFRES_CLES[1]?.phrase).toContain(`${valeurPme} des PME`);
  });
});
