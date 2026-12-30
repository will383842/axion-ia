/** Règles de délai des devis : paragraphe du devis (REFONTE-465). */
import { describe, expect, it } from "vitest";

import {
  CONDITIONS_PARTICULIERES_LIGNES_MAX,
  CONDITIONS_PARTICULIERES_MAX,
  motsSensiblesTrouves,
  normaliserConditionsParticulieres,
} from "@/server/qualiopi/devis/conditions-particulieres";

import {
  avecDroitDeRenoncer,
  poserDroitDeRenoncer,
  TEXTE_DROIT_DE_RENONCER,
  VERSION_TEXTE_DROIT_DE_RENONCER,
} from "./textes";

describe("paragraphe « Votre droit de renoncer »", () => {
  it("est versionné et passe la normalisation sans changer", () => {
    expect(VERSION_TEXTE_DROIT_DE_RENONCER).toBe("1");
    expect(TEXTE_DROIT_DE_RENONCER).toMatch(/^Votre droit de renoncer\. Si vous employez/);
    expect(TEXTE_DROIT_DE_RENONCER).toContain("14 jours");
    expect(TEXTE_DROIT_DE_RENONCER).toContain("7 premiers jours");
    expect(normaliserConditionsParticulieres(TEXTE_DROIT_DE_RENONCER)).toBe(
      TEXTE_DROIT_DE_RENONCER,
    );
    expect(motsSensiblesTrouves(TEXTE_DROIT_DE_RENONCER)).toEqual([]);
  });

  it("est posé à la fin, une seule fois, puis retiré", () => {
    const une = avecDroitDeRenoncer("Mon texte", true);
    expect(une).toBe(`Mon texte\n\n${TEXTE_DROIT_DE_RENONCER}`);
    expect(avecDroitDeRenoncer(une, true)).toBe(une);
    expect(avecDroitDeRenoncer(une, false)).toBe("Mon texte");
  });

  it("sans autre texte", () => {
    expect(avecDroitDeRenoncer(null, true)).toBe(TEXTE_DROIT_DE_RENONCER);
    expect(avecDroitDeRenoncer(TEXTE_DROIT_DE_RENONCER, false)).toBeNull();
    expect(avecDroitDeRenoncer(null, false)).toBeNull();
    expect(avecDroitDeRenoncer("  A  ", false)).toBe("  A  ");
  });

  it("retiré au milieu : pas de lignes vides en trop", () => {
    expect(avecDroitDeRenoncer(`A\n\n${TEXTE_DROIT_DE_RENONCER}\n\nB`, false)).toBe("A\n\nB");
  });

  it("texte trop long : résultat explicite, jamais de coupe", () => {
    const long = "a".repeat(CONDITIONS_PARTICULIERES_MAX - 10);
    expect(poserDroitDeRenoncer(long, true)).toMatchObject({
      ok: false,
      message: expect.stringContaining("trop longues"),
    });
  });

  it("trop de lignes : résultat explicite", () => {
    const lignes = Array(CONDITIONS_PARTICULIERES_LIGNES_MAX - 1)
      .fill("a")
      .join("\n");
    expect(poserDroitDeRenoncer(lignes, true)).toMatchObject({ ok: false });
  });

  it("à la limite exacte : accepté, texte entier", () => {
    const base = "a".repeat(CONDITIONS_PARTICULIERES_MAX - TEXTE_DROIT_DE_RENONCER.length - 2);
    const r = poserDroitDeRenoncer(base, true);
    expect(r).toEqual({ ok: true, texte: `${base}\n\n${TEXTE_DROIT_DE_RENONCER}` });
    expect(poserDroitDeRenoncer(`${base}a`, true)).toMatchObject({ ok: false });
  });

  it("le retrait n'est jamais refusé", () => {
    const long = "a".repeat(CONDITIONS_PARTICULIERES_MAX + 1);
    expect(poserDroitDeRenoncer(long, false)).toEqual({ ok: true, texte: long });
  });
});
