// « À faire » réunit ce qui attend un geste, trié par urgence puis le plus
// ancien d'abord ; les autres onglets rangent chaque étape à un seul endroit.

import { describe, expect, it } from "vitest";

import type { EtapeSuivi } from "../etape-suivi-apporteur";
import {
  appartientALOnglet,
  comparerAFaire,
  ongletDeLEtape,
  ONGLETS_CANDIDATS,
  rangUrgence,
  type ContexteLigne,
  type OngletEtape,
} from "../onglets-candidats-apporteurs";
import type { SuiviInvitation } from "../relance-invitation";

const MAINTENANT = new Date("2026-12-07T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);

function ctx(suivi: Partial<SuiviInvitation> | null = null): ContexteLigne {
  return {
    suivi: suivi ? { invitation: null, relances: [], echange: null, ...suivi } : null,
    dossier: null,
    submittedAt: jours(30),
    maintenant: MAINTENANT,
  };
}

describe("l'onglet d'une étape", () => {
  const cas: ReadonlyArray<[EtapeSuivi, OngletEtape]> = [
    [{ type: "candidat", motif: null }, "nouveaux"],
    [{ type: "echange-reserve", le: null }, "echange-reserve"],
    [{ type: "echange-fait", aRevoir: false }, "a-noter"],
    [{ type: "absent" }, "a-noter"],
    [{ type: "echange-reporte" }, "a-noter"],
    [{ type: "retenu" }, "contrat-a-envoyer"],
    [{ type: "retenu-sans-contrat" }, "contrat-a-envoyer"],
    [{ type: "contrat-envoye", le: jours(4) }, "contrat-envoye"],
    [{ type: "dossier-a-completer" }, "contrat-envoye"],
    [{ type: "dossier-signe" }, "a-contresigner"],
    [{ type: "contrat-contresigne", le: null }, "signes"],
    [{ type: "non-retenu" }, "clos"],
    [{ type: "dossier-refuse" }, "clos"],
    [{ type: "contrat-termine" }, "clos"],
    [{ type: "sans-suite" }, "clos"],
  ];
  it.each(cas)("%j → %s", (etape, attendu) => {
    expect(ongletDeLEtape(etape, ctx())).toBe(attendu);
  });

  it("un lien parti depuis 14 jours ou moins reste « Lien envoyé », au-delà « Sans nouvelles »", () => {
    const etape = (le: Date): EtapeSuivi => ({ type: "lien-envoye", le, annule: false });
    expect(ongletDeLEtape(etape(jours(14)), ctx({ invitation: jours(14) }))).toBe("lien-envoye");
    expect(ongletDeLEtape(etape(jours(15)), ctx({ invitation: jours(15) }))).toBe("sans-nouvelles");
  });

  it("un rappel récent remet le compteur à zéro", () => {
    const etape: EtapeSuivi = { type: "lien-envoye", le: jours(33), annule: false };
    expect(ongletDeLEtape(etape, ctx({ invitation: jours(33), relances: [jours(3)] }))).toBe(
      "lien-envoye",
    );
  });
});

describe("l'onglet « À faire »", () => {
  it("réunit à contresigner, contrat à envoyer, à noter, nouveaux, sans nouvelles — et rien d'autre", () => {
    const dedans = ONGLETS_CANDIDATS.map((o) => o.onglet)
      .filter((o): o is OngletEtape => o !== "a-faire")
      .filter((o) => appartientALOnglet("a-faire", o));
    expect(dedans.sort()).toEqual(
      ["a-contresigner", "a-noter", "contrat-a-envoyer", "nouveaux", "sans-nouvelles"].sort(),
    );
  });

  it("classe l'urgence : à contresigner > contrat à envoyer > à noter > nouveaux > sans nouvelles", () => {
    const ordre: OngletEtape[] = [
      "a-contresigner",
      "contrat-a-envoyer",
      "a-noter",
      "nouveaux",
      "sans-nouvelles",
    ];
    expect(ordre.map(rangUrgence)).toEqual([0, 1, 2, 3, 4]);
  });

  it("trie par rang puis le plus ancien d'abord", () => {
    const lignes = [
      { id: "sn", onglet: "sans-nouvelles" as const, depuis: jours(40) },
      { id: "n-recent", onglet: "nouveaux" as const, depuis: jours(1) },
      { id: "c-recent", onglet: "contrat-a-envoyer" as const, depuis: jours(2) },
      { id: "c-ancien", onglet: "contrat-a-envoyer" as const, depuis: jours(9) },
      { id: "sig", onglet: "a-contresigner" as const, depuis: jours(1) },
      { id: "n-ancien", onglet: "nouveaux" as const, depuis: jours(5) },
      { id: "note", onglet: "a-noter" as const, depuis: jours(3) },
    ];
    expect([...lignes].sort(comparerAFaire).map((l) => l.id)).toEqual([
      "sig",
      "c-ancien",
      "c-recent",
      "note",
      "n-ancien",
      "n-recent",
      "sn",
    ]);
  });

  it("les onglets de la maquette sont onze, « À faire » en tête", () => {
    expect(ONGLETS_CANDIDATS).toHaveLength(11);
    expect(ONGLETS_CANDIDATS[0]).toEqual({ onglet: "a-faire", libelle: "À faire" });
  });
});
