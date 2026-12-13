// La colonne « Date utile » dit la date qui compte à CETTE étape ; la prochaine
// action est UN bouton, avec les mêmes droits que le bandeau de la fiche.

import { describe, expect, it } from "vitest";

import {
  dateUtile,
  ilYA,
  libelleCreneau,
  prochaineAction,
  type ContexteLigne,
} from "../onglets-candidats-apporteurs";
import type { SuiviInvitation } from "../relance-invitation";

const MAINTENANT = new Date("2026-12-07T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);

function ctx(suivi: Partial<SuiviInvitation> | null = null, submittedAt = jours(3)): ContexteLigne {
  return {
    suivi: suivi ? { invitation: null, relances: [], echange: null, ...suivi } : null,
    dossier: null,
    submittedAt,
    maintenant: MAINTENANT,
  };
}

describe("la date utile", () => {
  it("un échange à venir : jour, date et heure de Paris", () => {
    const le = new Date("2026-12-12T13:00:00Z"); // 14 h à Paris (hiver)
    expect(libelleCreneau(le)).toBe("sam. 12/12 · 14 h");
    expect(dateUtile({ type: "echange-reserve", le }, ctx()).texte).toBe(
      "Échange sam. 12/12 · 14 h",
    );
    expect(libelleCreneau(new Date("2026-12-12T13:30:00Z"))).toBe("sam. 12/12 · 14 h 30");
  });

  it("un nouveau candidat : reçu il y a N j", () => {
    expect(dateUtile({ type: "candidat", motif: null }, ctx()).texte).toBe("Reçu il y a 3 j");
  });

  it("un lien envoyé : la dernière action (rappel compris)", () => {
    const c = ctx({ invitation: jours(33), relances: [jours(10)] });
    expect(dateUtile({ type: "lien-envoye", le: jours(33), annule: false }, c).texte).toBe(
      "Lien il y a 10 j",
    );
  });

  it("retenu, contrat envoyé, contresigné", () => {
    const retenu = ctx({ decision: { type: "retenu", le: jours(6) } });
    expect(dateUtile({ type: "retenu-sans-contrat" }, retenu).texte).toBe("Retenu il y a 6 j");
    expect(dateUtile({ type: "contrat-envoye", le: jours(4) }, ctx()).texte).toBe(
      "Contrat envoyé il y a 4 j",
    );
    expect(dateUtile({ type: "contrat-contresigne", le: jours(2) }, ctx()).texte).toBe(
      "Contresigné il y a 2 j",
    );
  });

  it("garde la date de candidature en repli, jamais une date inventée", () => {
    const c = ctx(null, jours(12));
    const u = dateUtile({ type: "non-retenu" }, c);
    expect(u.texte).toBe("Non retenu");
    expect(u.depuis).toEqual(jours(12));
  });

  it("ilYA : aujourd'hui, jours, mois", () => {
    expect(ilYA(MAINTENANT, MAINTENANT)).toBe("aujourd'hui");
    expect(ilYA(jours(91), MAINTENANT)).toBe("il y a 3 mois");
  });
});

describe("la prochaine action", () => {
  const droits = { peutEngager: true, aUnEchange: true };

  it("un bouton par étape qui attend un geste, aucun quand on attend", () => {
    expect(prochaineAction({ type: "candidat", motif: null }, ctx(), droits)?.libelle).toBe(
      "Envoyer le lien",
    );
    expect(prochaineAction({ type: "dossier-signe" }, ctx(), droits)?.libelle).toBe("Contresigner");
    expect(prochaineAction({ type: "absent" }, ctx(), droits)?.libelle).toBe("Noter l'échange");
    expect(prochaineAction({ type: "echange-reserve", le: null }, ctx(), droits)).toBeNull();
    expect(prochaineAction({ type: "sans-suite" }, ctx(), droits)).toBeNull();
  });

  it("relancer seulement après 14 jours sans nouvelles", () => {
    const recent = ctx({ invitation: jours(5) });
    const ancien = ctx({ invitation: jours(33) });
    expect(
      prochaineAction({ type: "lien-envoye", le: jours(5), annule: false }, recent, droits),
    ).toBeNull();
    expect(
      prochaineAction({ type: "lien-envoye", le: jours(33), annule: false }, ancien, droits)
        ?.libelle,
    ).toBe("Relancer");
  });

  it("le contrat ne part que d'un administrateur avec un échange rattaché", () => {
    expect(prochaineAction({ type: "retenu-sans-contrat" }, ctx(), droits)?.type).toBe(
      "ouvrir-contrat",
    );
    expect(
      prochaineAction({ type: "retenu-sans-contrat" }, ctx(), {
        peutEngager: false,
        aUnEchange: true,
      }),
    ).toBeNull();
    expect(
      prochaineAction({ type: "retenu-sans-contrat" }, ctx(), {
        peutEngager: true,
        aUnEchange: false,
      }),
    ).toBeNull();
  });
});
