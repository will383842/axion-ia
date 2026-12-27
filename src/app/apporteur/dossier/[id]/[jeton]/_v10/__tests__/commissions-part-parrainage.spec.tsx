// 5-F5 : la part de parrainage dite clairement dans « Mes commissions ». Aucun calcul ne change.
// Montants et prime INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import type {
  CommissionVue,
  EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import {
  commissionJourneeIaCents,
  PARRAINAGE_BPS,
  PARRAINAGE_MOIS,
  partParrainage,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "@/features/apporteurs-reseau/regles";

import type { ContexteEspace } from "../../_vues/contexte";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { euros, TEXTES_PART_PARRAINAGE_V10 } from "../textes-v10/commissions";
import { ID, JETON } from "./commissions-jeux";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const SIGNE = new Date("2027-01-04T10:00:00Z");
const COMMANDE = new Date("2027-02-01T10:00:00Z");
// Une Journée vendue sous le prix de référence : la commission est réduite, la part aussi.
const PRIX_REMISE = Math.round(PRIX_REFERENCE_JOURNEE_IA_CENTS * 0.93);
const COMMISSION = commissionJourneeIaCents(PRIX_REMISE, 1);
const PART = partParrainage({
  commissionFilleulCents: COMMISSION,
  filleulSigneAt: SIGNE,
  commandeSigneeAt: COMMANDE,
});

const ligne = (extra: Partial<CommissionVue>): CommissionVue => ({
  cle: "p0",
  nature: "Parrainage",
  montantCents: PART,
  etat: "facturee",
  numeroFacture: "AF-ESSAI-1",
  factureLe: new Date("2027-03-01T10:00:00Z"),
  echeanceLe: null,
  verseeLe: null,
  numeroAvoir: null,
  ...extra,
});
const vue = (hors: CommissionVue[]): EspaceCommissionsVue => ({
  entreprises: [],
  horsEntreprise: hors,
  virements: [],
  pieces: [],
  tronque: false,
});
const rendu = (hors: CommissionVue[]) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10
      dossier={{ id: ID, prenom: "Marie" }}
      contexte={APPORTEUR}
      vue={vue(hors)}
      releves={[]}
      sousContrat
    />,
  )
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\s\u202f\u00a0]+/g, " ");
const PRIME = ligne({ cle: "h0", nature: "Prime exceptionnelle", prime: true });

afterEach(() => {
  delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
});

describe("part de parrainage", () => {
  it("se calcule sur la commission réelle (prix remisé), pas sur le forfait plein", () => {
    const pleine = commissionJourneeIaCents(PRIX_REFERENCE_JOURNEE_IA_CENTS, 1);
    expect(COMMISSION).toBeLessThan(pleine);
    expect(PART).toBe(Math.round(COMMISSION / 10));
  });

  it("règle du tiers : avec une prime inventée, part et prime restent sous un tiers de la commission", () => {
    const primeInventee = Math.floor(COMMISSION / 5);
    expect(PART + primeInventee).toBeLessThanOrEqual(Math.floor(COMMISSION / 3));
  });

  it("allumé : la ligne est nommée et expliquée, le montant ne change pas", () => {
    const eteint = rendu([ligne({})]);
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    const t = rendu([ligne({})]);
    expect(t).toContain("Part de parrainage");
    // Le texte écrit le taux et la durée : ils doivent rester ceux du calcul.
    expect(t).toContain(`${PARRAINAGE_BPS / 100} % des commissions`);
    expect(t).toContain(`dans les ${PARRAINAGE_MOIS} mois`);
    expect(t).toContain(euros(PART).replace(/[\s\u202f\u00a0]+/g, " "));
    expect(t.match(/\d+,\d{2} €/g)).toEqual(eteint.match(/\d+,\d{2} €/g));
  });

  it("éteint : aucune phrase ajoutée", () => {
    const t = rendu([ligne({})]);
    expect(t).not.toContain("Part de parrainage");
    expect(t).not.toContain("10 %");
  });

  it("une prime seule n'est jamais dite « parrainage »", () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    const t = rendu([PRIME]);
    expect(t).not.toContain("Part de parrainage");
    expect(t).toContain("Prime exceptionnelle");
  });

  // Le titre et le montant se lisent ensemble : la phrase d'explication contient aussi « Part de parrainage ».
  const carte = `Part de parrainage ${euros(PART).replace(/[\s\u202f\u00a0]+/g, " ")}`;

  it("allumé : la CARTE porte le nouveau titre, due ou versée ; éteint : l'ancien", () => {
    const versee = ligne({ etat: "versee", verseeLe: new Date("2027-03-20T10:00:00Z") });
    for (const l of [ligne({}), versee]) {
      expect(rendu([l])).not.toContain(carte);
      process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
      expect(rendu([l])).toContain(carte);
      delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    }
  });

  it("part et prime ensemble : chacune son titre et son montant, la phrase reste", () => {
    process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
    const t = rendu([{ ...PRIME, montantCents: 12_345 }, ligne({})]);
    expect(t).toContain("Prime exceptionnelle 123,45 €");
    expect(t).toContain(carte);
    expect(t).toContain(TEXTES_PART_PARRAINAGE_V10.explication);
    expect(t).toContain("Ce n'est pas une prime de challenge.");
  });
});
