// « Contrat demandé » : le candidat a cliqué le bouton de l'e-mail « après notre échange »
// (2026-12-08). La liste le range dans « Contrat à envoyer » (rang 1 de « À faire »), le bandeau de
// la fiche le dit, et rien d'autre ne change.

import { describe, expect, it } from "vitest";

import {
  etapeDuSuivi,
  libelleEtapeSuivi,
  tonEtapeSuivi,
  precisionEtapeSuivi,
  motifArchivageAuto,
  type DossierApporteurResume,
  type EtapeSuivi,
} from "../etape-suivi-apporteur";
import {
  comparerAFaire,
  dateUtile,
  ligneDansAFaire,
  ongletDeLEtape,
  prochaineAction,
  rangUrgence,
  type ContexteLigne,
} from "../onglets-candidats-apporteurs";
import { etapeEnUnMot } from "../etape-en-un-mot";
import { prochaineEtape } from "../prochaine-etape-apporteur";
import type { SuiviInvitation } from "../relance-invitation";

const MAINTENANT = new Date("2026-12-12T10:00:00Z");
const DEMANDE = new Date("2026-12-09T13:05:00Z");

function suivi(over: Partial<SuiviInvitation> = {}): SuiviInvitation {
  return { invitation: new Date("2026-12-01T09:00:00Z"), relances: [], echange: null, ...over };
}
const dossier = (over: Partial<DossierApporteurResume> = {}): DossierApporteurResume => ({
  id: "d1",
  statut: "dossier_en_cours",
  signeParSocieteAt: null,
  contratEnvoyeLe: null,
  ...over,
});
const ctx = (
  s: SuiviInvitation | null = null,
  d: DossierApporteurResume | null = null,
): ContexteLigne => ({
  suivi: s,
  dossier: d,
  submittedAt: new Date("2026-11-20T10:00:00Z"),
  maintenant: MAINTENANT,
});
const etape = (d: Parameters<typeof etapeDuSuivi>[0]) => etapeDuSuivi(d, MAINTENANT);

describe("l'étape « contrat demandé »", () => {
  it("naît du clic : « Contrat demandé le JJ/MM », ton orange, sans précision", () => {
    const e = etape({ contratDemandeLe: DEMANDE });
    expect(e).toEqual({ type: "contrat-demande", le: DEMANDE });
    expect(libelleEtapeSuivi(e)).toBe("Contrat demandé le 09/12");
    expect(tonEtapeSuivi(e)).toBe("warning");
    expect(precisionEtapeSuivi(e)).toBeNull();
  });

  it("l'emporte sur toute décision (non retenu, absent, retenu, à revoir) et sur « sans suite »", () => {
    for (const decision of [
      { type: "non-retenu", le: new Date("2026-12-05T10:00:00Z") },
      { type: "absent", le: new Date("2026-12-05T10:00:00Z") },
      { type: "retenu", le: new Date("2026-12-05T10:00:00Z") },
      { type: "a-revoir" },
      { type: "reporte" },
    ] as const) {
      const e = etape({ contratDemandeLe: DEMANDE, suivi: suivi({ decision: decision as never }) });
      expect(e.type, decision.type).toBe("contrat-demande");
    }
    expect(etape({ contratDemandeLe: DEMANDE, sansSuite: true }).type).toBe("contrat-demande");
    expect(
      etape({
        contratDemandeLe: DEMANDE,
        suivi: suivi({ echange: "reserve", echangeLe: new Date("2026-12-02T10:00:00Z") }),
      }).type,
    ).toBe("contrat-demande");
  });

  it("ne l'emporte PAS sur un dossier ouvert : le contrat est déjà en route", () => {
    expect(etape({ contratDemandeLe: DEMANDE, dossier: dossier() }).type).toBe("retenu");
    expect(
      etape({
        contratDemandeLe: DEMANDE,
        dossier: dossier({ contratEnvoyeLe: new Date("2026-12-10T10:00:00Z") }),
      }).type,
    ).toBe("contrat-envoye");
    expect(
      etape({ contratDemandeLe: DEMANDE, dossier: dossier({ statut: "a_verifier" }) }).type,
    ).toBe("dossier-signe");
    expect(etape({ contratDemandeLe: DEMANDE, dossier: dossier({ statut: "signe" }) }).type).toBe(
      "contrat-contresigne",
    );
  });

  it("sans demande, rien ne change", () => {
    expect(etape({}).type).toBe("candidat");
    expect(etape({ contratDemandeLe: null }).type).toBe("candidat");
    expect(etape({ suivi: suivi({ decision: { type: "non-retenu", le: DEMANDE } }) }).type).toBe(
      "non-retenu",
    );
  });

  it("n'archive jamais tout seul", () => {
    expect(motifArchivageAuto({ type: "contrat-demande", le: DEMANDE })).toBeNull();
  });
});

describe("la liste : onglet, rang, date, geste", () => {
  const e: EtapeSuivi = { type: "contrat-demande", le: DEMANDE };

  it("« Contrat à envoyer », rang 1 de « À faire » (les rangs ne sont pas renumérotés)", () => {
    expect(ongletDeLEtape(e, ctx())).toBe("contrat-a-envoyer");
    expect(rangUrgence("contrat-a-envoyer")).toBe(1);
    expect(rangUrgence("a-contresigner")).toBe(0);
    expect(rangUrgence("a-noter")).toBe(2);
    expect(rangUrgence("nouveaux")).toBe(3);
    expect(ligneDansAFaire("contrat-a-envoyer", e, ctx())).toBe(true);
  });

  it("dans « À faire », il passe après un « À contresigner » et avant un « À noter »", () => {
    const lignes = [
      { onglet: "a-noter" as const, depuis: new Date("2026-12-01T10:00:00Z") },
      { onglet: "contrat-a-envoyer" as const, depuis: DEMANDE },
      { onglet: "a-contresigner" as const, depuis: new Date("2026-12-11T10:00:00Z") },
    ];
    expect([...lignes].sort(comparerAFaire).map((l) => l.onglet)).toEqual([
      "a-contresigner",
      "contrat-a-envoyer",
      "a-noter",
    ]);
  });

  it("la date utile : « Contrat demandé il y a 2 j », triée sur la date de la demande", () => {
    const d = dateUtile(e, ctx());
    expect(d.texte).toBe("Contrat demandé il y a 2 j");
    expect(d.depuis).toEqual(DEMANDE);
  });

  it("le geste : « Envoyer le contrat » quand un administrateur a un échange rattaché", () => {
    expect(prochaineAction(e, ctx(), { peutEngager: true, aUnEchange: true })).toEqual({
      type: "ouvrir-contrat",
      libelle: "Envoyer le contrat",
    });
  });

  it("sans échange rattaché ou sans droit : un lien vers la fiche, la demande ne se perd jamais", () => {
    for (const droits of [
      { peutEngager: true, aUnEchange: false },
      { peutEngager: false, aUnEchange: true },
      { peutEngager: false, aUnEchange: false },
    ]) {
      expect(prochaineAction(e, ctx(), droits)).toMatchObject({ type: "fiche" });
    }
  });

  it("l'étape en un mot", () => {
    expect(etapeEnUnMot(e, "contrat-a-envoyer")).toMatchObject({
      mot: "Contrat demandé",
      ton: "warning",
    });
  });
});

describe("le bandeau de la fiche", () => {
  const e: EtapeSuivi = { type: "contrat-demande", le: DEMANDE };
  const base = { suivi: null, dossier: null, maintenant: MAINTENANT };

  it("dit la demande et propose l'envoi du contrat à l'administrateur qui a un échange", () => {
    const p = prochaineEtape(e, { ...base, peutEngager: true, aUnEchange: true });
    expect(p.phrase).toContain("demandé son contrat le 09/12");
    expect(p.bouton).toEqual({ type: "ouvrir-contrat" });
  });

  it("sans échange rattaché : le dit, et renvoie à l'échange", () => {
    const p = prochaineEtape(e, { ...base, peutEngager: true, aUnEchange: false });
    expect(p.bouton).toMatchObject({ type: "ancre" });
    expect(p.phrase).toContain("rattach");
  });

  it("sans droit : un administrateur doit l'envoyer", () => {
    const p = prochaineEtape(e, { ...base, peutEngager: false, aUnEchange: true });
    expect(p.bouton).toBeNull();
    expect(p.phrase).toContain("administrateur");
  });
});
