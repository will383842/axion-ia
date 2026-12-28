import { describe, expect, it } from "vitest";
import { evaluerDepense, jugerConfirmation } from "../confirmation-depense";

const depassement = evaluerDepense({
  estimeUsd: 15,
  maxUsd: 30,
  resteJourUsd: 10,
  resteMoisUsd: 100,
  alerteReservation: null,
})!;

describe("jugerConfirmation", () => {
  it("dépassement sans case : manquante", () => {
    expect(jugerConfirmation(depassement, undefined)).toBe("manquante");
    expect(
      jugerConfirmation(depassement, { confirmee: false, montants: depassement.montants }),
    ).toBe("manquante");
  });
  it("case cochée sur les montants montrés : ok", () => {
    expect(
      jugerConfirmation(depassement, { confirmee: true, montants: depassement.montants }),
    ).toBe("ok");
  });
  it("montants périmés : changée ; plus aucun dépassement : rien à confirmer", () => {
    expect(jugerConfirmation(depassement, { confirmee: true, montants: "1|2|3|4" })).toBe(
      "changee",
    );
    expect(jugerConfirmation(null, { confirmee: true, montants: depassement.montants })).toBe("ok");
  });
  it("sans dépassement : rien à confirmer", () => {
    expect(jugerConfirmation(null, undefined)).toBe("ok");
    expect(jugerConfirmation(null, { confirmee: false, montants: "" })).toBe("ok");
  });
});

describe("empreinte des montants", () => {
  const avec = (alerteReservation: string) =>
    evaluerDepense({
      estimeUsd: 15,
      maxUsd: 30,
      resteJourUsd: 10,
      resteMoisUsd: 100,
      alerteReservation,
    })!.montants;

  it("une autre campagne a changé le montant réservé : les montants ont changé", () => {
    expect(avec("réserve jusqu'à 18 $ sur 10 $")).not.toBe(avec("réserve jusqu'à 27 $ sur 10 $"));
    expect(avec("réserve jusqu'à 18 $ sur 10 $").length).toBeLessThanOrEqual(200);
  });

  it("chiffres de la réservation changés, à nature égale : redemandé", () => {
    const reponse = { confirmee: true, montants: avec("réserve jusqu'à 18 $ sur 10 $") };
    const maintenant = evaluerDepense({
      estimeUsd: 15,
      maxUsd: 30,
      resteJourUsd: 10,
      resteMoisUsd: 100,
      alerteReservation: "réserve jusqu'à 27 $ sur 10 $",
    });
    expect(jugerConfirmation(maintenant, reponse)).toBe("changee");
  });
});

describe("B1 : un reste qui bouge n'est pas un nouveau chiffre", () => {
  const base = {
    estimeUsd: 15,
    maxUsd: 30,
    resteJourUsd: 12.4,
    resteMoisUsd: 100,
    alerteReservation: null as string | null,
  };
  const ev = (d: Partial<typeof base> = {}) => evaluerDepense({ ...base, ...d });
  const juger = (montres: ReturnType<typeof ev>, maintenant: ReturnType<typeof ev>) =>
    jugerConfirmation(maintenant, { confirmee: true, montants: montres!.montants });

  it("reste du jour de 12,40 à 12,37 : accepté", () => {
    expect(juger(ev(), ev({ resteJourUsd: 12.37 }))).toBe("ok");
  });
  it("reste du mois qui bouge : accepté", () => {
    expect(juger(ev(), ev({ resteMoisUsd: 99.97 }))).toBe("ok");
  });
  it.each([
    ["estimé", { estimeUsd: 16.5 }],
    ["maximum", { maxUsd: 33 }],
  ])("%s changé : redemandé", (_n, d) => {
    expect(juger(ev(), ev(d))).toBe("changee");
  });
  it.each([
    ["dépasse le mois", { resteMoisUsd: 20 }],
    ["reste du jour inconnu", { resteJourUsd: null as unknown as number }],
    ["reste du mois inconnu", { resteMoisUsd: null as unknown as number }],
    ["budget non réglé", { alerteReservation: "Budget du jour non réglé." }],
  ])("nouvel avertissement (%s) : redemandé une fois, puis accepté", (_n, d) => {
    expect(juger(ev(), ev(d))).toBe("changee");
    expect(juger(ev(d), ev(d))).toBe("ok");
  });
  it("un avertissement disparaît parce qu'un reste est remonté : accepté", () => {
    expect(juger(ev({ resteMoisUsd: 20 }), ev())).toBe("ok");
  });
});
