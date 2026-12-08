// « À faire » ne garde que les actions réelles : plus de « Sans nouvelles », et
// un « À noter » de 30 jours ou plus n'y est plus (il reste dans son onglet).

import { describe, expect, it } from "vitest";

import type { EtapeSuivi } from "../etape-suivi-apporteur";
import {
  JOURS_A_NOTER_DANS_A_FAIRE,
  ligneDansAFaire,
  rangUrgence,
  type ContexteLigne,
  type OngletEtape,
} from "../onglets-candidats-apporteurs";
import type { SuiviInvitation } from "../relance-invitation";

const MAINTENANT = new Date("2026-12-08T10:00:00Z");
const jours = (n: number) => new Date(MAINTENANT.getTime() - n * 86_400_000);
const ctx = (
  suivi: Partial<SuiviInvitation> | null = null,
  submittedAt = jours(100),
): ContexteLigne => ({
  suivi: suivi ? { invitation: null, relances: [], echange: null, ...suivi } : null,
  dossier: null,
  submittedAt,
  maintenant: MAINTENANT,
});
const dans = (onglet: OngletEtape, etape: EtapeSuivi, c: ContexteLigne) =>
  ligneDansAFaire(onglet, etape, c);

describe("« À faire » ne garde que les actions", () => {
  it("le seuil de « À noter » est de 30 jours", () => {
    expect(JOURS_A_NOTER_DANS_A_FAIRE).toBe(30);
  });

  it("« Sans nouvelles » n'y figure plus, quel que soit l'âge", () => {
    expect(rangUrgence("sans-nouvelles")).toBeNull();
    const e: EtapeSuivi = { type: "lien-envoye", le: jours(20), annule: false };
    expect(dans("sans-nouvelles", e, ctx({ invitation: jours(20) }))).toBe(false);
  });

  it.each<[string, EtapeSuivi, Partial<SuiviInvitation>]>([
    ["échange fait", { type: "echange-fait", aRevoir: false }, {}],
    ["absent", { type: "absent" }, {}],
    ["reporté", { type: "echange-reporte" }, {}],
  ])("%s : dedans à 29 jours, dehors à 30 jours", (_n, etape, extra) => {
    expect(dans("a-noter", etape, ctx({ ...extra, echangeLe: jours(29) }))).toBe(true);
    expect(dans("a-noter", etape, ctx({ ...extra, echangeLe: jours(30) }))).toBe(false);
  });

  it("à défaut de date d'échange, la date utile de l'étape fait foi", () => {
    // pas d'échangeLe : dateUtile retombe sur la date de candidature
    expect(dans("a-noter", { type: "echange-reporte" }, ctx(null, jours(31)))).toBe(false);
    expect(dans("a-noter", { type: "echange-reporte" }, ctx(null, jours(3)))).toBe(true);
  });

  it("Nouveaux, Contrat à envoyer et À contresigner restent dedans, même anciens", () => {
    expect(dans("nouveaux", { type: "candidat", motif: null }, ctx(null, jours(200)))).toBe(true);
    expect(dans("contrat-a-envoyer", { type: "retenu" }, ctx(null, jours(200)))).toBe(true);
    expect(dans("a-contresigner", { type: "dossier-signe" }, ctx(null, jours(200)))).toBe(true);
  });

  it("les autres onglets n'y sont pas", () => {
    expect(dans("lien-envoye", { type: "lien-envoye", le: jours(2), annule: false }, ctx())).toBe(
      false,
    );
    expect(dans("clos", { type: "non-retenu" }, ctx())).toBe(false);
  });
});
