// @vitest-environment node

/**
 * C7d : la notice « page et canal d'arrivée » ne doit plus jamais retomber dans les défauts relevés
 * par la relecture de #3251 : « première visite » (inexact : le jour est celui du premier ACCORD),
 * conservation non bornée, double virgule, bannière sans Meta qui perd « Microsoft » et le transfert
 * UE → États-Unis.
 */
import { describe, expect, it } from "vitest";
import {
  ARRIVEE_CONSERVATION_EN,
  ARRIVEE_CONSERVATION_FR,
  ARRIVEE_CONSERVATION_MOIS,
  ARRIVEE_FINALITES_EN,
  ARRIVEE_FINALITES_FR,
  ARRIVEE_JOUR_EN,
  ARRIVEE_JOUR_FR,
  BANNIERE_SANS_META_EN,
  BANNIERE_SANS_META_FR,
} from "../arrivee-notice";
import { ARRIVEE_CONSERVATION_MOIS as MOIS_DU_CODE } from "@/lib/arrivee";
import * as legal from "../legal";

/** Tout le texte de legal.ts, à plat, quelle que soit la forme exportée. */
function aplatir(valeur: unknown): string {
  if (typeof valeur === "string") return valeur + "\n";
  if (Array.isArray(valeur)) return valeur.map(aplatir).join("");
  if (valeur && typeof valeur === "object") return Object.values(valeur).map(aplatir).join("");
  return "";
}
const TEXTE = aplatir(legal);

describe("notice d'arrivée : source unique et corrections", () => {
  it("le texte de legal.ts est bien lu (témoin de non-vacuité)", () => {
    expect(TEXTE).toContain("axion_utm");
    expect(TEXTE).toContain(ARRIVEE_CONSERVATION_FR);
    expect(TEXTE).toContain(ARRIVEE_CONSERVATION_EN);
  });

  it("🛑 jamais « première visite » : le jour est celui du premier accord", () => {
    expect(TEXTE).not.toMatch(/première visite|first visit/i);
    expect(TEXTE).toContain(ARRIVEE_JOUR_FR);
    expect(TEXTE).toContain(ARRIVEE_JOUR_EN);
    expect(ARRIVEE_JOUR_FR).toMatch(/accord/);
  });

  it("🛑 la conservation est bornée, en mois, et égale à celle que la purge applique", () => {
    expect(ARRIVEE_CONSERVATION_MOIS).toBe(MOIS_DU_CODE);
    expect(ARRIVEE_CONSERVATION_FR).toContain(`${MOIS_DU_CODE} mois`);
    expect(ARRIVEE_CONSERVATION_EN).toContain(`${MOIS_DU_CODE} months`);
    expect(TEXTE).not.toMatch(/aussi longtemps que la fiche|for as long as the corresponding/i);
  });

  it("🛑 la notice dit ce que fait le code : trace effacée à 13 mois, origine d'une demande gardée avec la demande", () => {
    expect(ARRIVEE_CONSERVATION_FR).toMatch(
      /rendez-vous, la page et le canal d'arrivée sont effacés/,
    );
    expect(ARRIVEE_CONSERVATION_FR).toMatch(/la date du rendez-vous reste avec le rendez-vous/);
    expect(ARRIVEE_CONSERVATION_FR).toMatch(
      /campagne est conservée avec le rendez-vous, pour la même durée que lui/,
    );
    expect(ARRIVEE_CONSERVATION_FR).toMatch(/conservée avec cette demande, pour la même durée/);
    expect(ARRIVEE_CONSERVATION_FR).toContain("« Durée de conservation »");
    expect(ARRIVEE_CONSERVATION_EN).toMatch(/same duration/);
    // Aucune durée que le code n'applique pas.
    const NOTICE = [
      ARRIVEE_CONSERVATION_FR,
      ARRIVEE_CONSERVATION_EN,
      ARRIVEE_FINALITES_FR,
      ARRIVEE_FINALITES_EN,
    ].join("\n");
    expect(NOTICE).not.toMatch(
      /3 ans|3 years|dernier contact|last contact|tant que celle-ci existe/,
    );
    expect(ARRIVEE_CONSERVATION_EN).toContain("“Retention period”");
    // Provenance seulement avec la mesure ; Calendly nommé comme destinataire.
    expect(ARRIVEE_FINALITES_FR).toMatch(/qu'avec la mesure/);
    expect(ARRIVEE_FINALITES_FR).toMatch(/Calendly/);
    expect(ARRIVEE_FINALITES_EN).toMatch(/Calendly/);
  });

  it("🛑 aucune double virgule dans la notice", () => {
    expect(TEXTE).not.toMatch(/,,/);
  });

  it("🛑 la bannière sans Meta nomme Microsoft et le transfert UE → États-Unis (FR et EN)", () => {
    expect(BANNIERE_SANS_META_FR).toMatch(/Microsoft Clarity/);
    expect(BANNIERE_SANS_META_FR).toMatch(/UE → États-Unis/);
    expect(BANNIERE_SANS_META_EN).toMatch(/Microsoft Clarity/);
    expect(BANNIERE_SANS_META_EN).toMatch(/EU → US/);
    expect(BANNIERE_SANS_META_FR).not.toMatch(/,,/);
    expect(BANNIERE_SANS_META_EN).not.toMatch(/,,/);
  });

  it("la bannière sans Meta reste courte (le test du composant borne le total à 200 caractères)", () => {
    expect(BANNIERE_SANS_META_FR.length).toBeLessThanOrEqual(160);
    expect(BANNIERE_SANS_META_EN.length).toBeLessThanOrEqual(160);
  });
});
