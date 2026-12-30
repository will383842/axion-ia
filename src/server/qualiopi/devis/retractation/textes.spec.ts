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
  it("est le texte retenu, mot pour mot", () => {
    expect(TEXTE_DROIT_DE_RENONCER).toBe(
      "Votre droit de renoncer. Si vous employez cinq salariés au plus et si vous signez ce devis lors d'une rencontre avec nous hors de nos locaux (dans votre entreprise, sur un salon, à un événement), ou à distance juste après que nous vous avons sollicité en personne lors d'une telle rencontre, vous pouvez y renoncer sans donner de raison pendant 14 jours à compter de la signature du devis par les deux parties. Si le dernier jour est un samedi, un dimanche ou un jour férié, vous avez jusqu'au jour ouvrable suivant. Écrivez à contact@axion-ia.com ou renvoyez le formulaire joint. Nous ne vous demandons et ne recevons aucun paiement pendant les 7 premiers jours : un versement prévu « à la signature » n'est dû qu'ensuite. Si vous voulez que nous commencions avant la fin des 14 jours, demandez-le par écrit et reconnaissez que vous perdrez ce droit une fois la prestation entièrement faite. Si vous renoncez après le début, vous payez seulement la part déjà faite, au prorata du prix. Nous remboursons le reste des sommes versées dans les 14 jours suivant la réception de votre renonciation.",
    );
  });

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
