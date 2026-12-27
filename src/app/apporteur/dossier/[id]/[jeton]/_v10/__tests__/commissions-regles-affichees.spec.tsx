// IMP-13 (argent) : « Mes commissions », « Pourquoi ce montant ? » et la grille lisent IMP-02.
// Libellé neutre « par virement groupé » ; aucune date de versement au-delà du départ + 30 jours.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import {
  LIBELLE_COMMISSION_DUE,
  LIBELLE_VERSEMENT,
  PIECES_DEMANDEES_LIBELLE,
  VERSEMENT_BLOQUE_LIBELLE,
  dateLimiteVersement,
} from "@/features/apporteurs-reseau/design-v10/regles-affichees";
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import type { ContexteEspace } from "../../_vues/contexte";
import { VueGrilleV10 } from "../VueGrilleV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { dateAffichable, dateLongue } from "../textes-v10/commissions";
import { ID, JETON } from "./commissions-jeux";

const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const DOSSIER = { id: ID, prenom: "Marie" };
const FACTURE = new Date("2026-12-01T10:00:00Z");
const LIMITE = dateLimiteVersement(FACTURE);
const TROP_TARD = new Date(LIMITE.getTime() + 86_400_000);

const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[\s\u202f\u00a0]+/g, " ");
const sansInsecables = (x: string) => x.replace(/[\s\u202f\u00a0]+/g, " ");

function vue(echeanceLe: Date): EspaceCommissionsVue {
  return {
    entreprises: [
      {
        cle: "e1",
        denomination: "Boulangerie Test",
        presenteeLe: new Date("2026-10-01T10:00:00Z"),
        etat: "validee",
        reserveeJusquAu: null,
        jusquAu: null,
        joursRestants: null,
        valideeLe: null,
        commissions: [
          {
            cle: "c1",
            nature: "Audit",
            montantCents: 30_000,
            etat: "facturee",
            numeroFacture: "AXI-APP-2026-0001",
            factureLe: FACTURE,
            echeanceLe,
            verseeLe: null,
            numeroAvoir: null,
          },
        ],
      },
    ],
    horsEntreprise: [],
    virements: [
      {
        numero: "AXI-APP-2026-0001",
        factureLe: FACTURE,
        echeanceLe,
        montants: { htCents: 30_000, tvaCents: null, ttcCents: 30_000 },
        regime: "franchise" as never,
      },
    ],
    pieces: [],
    tronque: false,
  } as unknown as EspaceCommissionsVue;
}

const rendre = (v: EspaceCommissionsVue) =>
  texte(
    renderToStaticMarkup(
      <VueMesCommissionsV10
        dossier={DOSSIER}
        contexte={APPORTEUR}
        vue={v}
        releves={[]}
        sousContrat
      />,
    ),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T09:00:00Z"));
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
});
afterEach(() => {
  vi.useRealTimers();
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
});

describe("dateAffichable : jamais au-delà du départ + 30 jours", () => {
  it("garde la limite exacte et ce qui est avant", () => {
    expect(dateAffichable(LIMITE, FACTURE)).toEqual(LIMITE);
    expect(dateAffichable(new Date(LIMITE.getTime() - 86_400_000), FACTURE)).not.toBeNull();
  });
  it("refuse un jour de plus, une date illisible ou absente", () => {
    expect(dateAffichable(TROP_TARD, FACTURE)).toBeNull();
    expect(dateAffichable(new Date(Number.NaN), FACTURE)).toBeNull();
    expect(dateAffichable(null, FACTURE)).toBeNull();
    expect(dateAffichable(LIMITE, null)).toBeNull();
  });
});

describe("Mes commissions : libellé neutre et date bornée", () => {
  it("échéance dans le délai : libellé neutre ET date", () => {
    const t = rendre(vue(LIMITE));
    expect(t).toContain(`Versement ${LIBELLE_VERSEMENT}.`);
    expect(t).toContain(`Au plus tard le ${dateLongue(LIMITE)}`);
    expect(t).toContain(LIBELLE_COMMISSION_DUE);
  });
  it("échéance au-delà de 30 jours : aucune date de versement, libellé neutre seul", () => {
    const t = rendre(vue(TROP_TARD));
    expect(t).toContain(`Versement ${LIBELLE_VERSEMENT}.`);
    expect(t).not.toContain(dateLongue(TROP_TARD));
    expect(t).not.toContain("Au plus tard le");
    expect(t).not.toMatch(/échéance indiquée/i);
  });
  it("le tiroir « Pourquoi ce montant ? » dit le versement neutre", () => {
    expect(rendre(vue(LIMITE))).toContain("Pourquoi ce montant ?");
    expect(rendre(vue(LIMITE))).toContain(LIBELLE_VERSEMENT);
  });
  it("aucun texte interdit", () => {
    const t = rendre(vue(LIMITE));
    expect(t).not.toMatch(/le 5 du mois|non assujetti|Montants fictifs/i);
  });
});

describe("La grille : règles de versement lues dans IMP-02", () => {
  const t = texte(
    renderToStaticMarkup(<VueGrilleV10 dossier={DOSSIER} contexte={APPORTEUR} sousContrat />),
  );
  it("porte le libellé de versement, la règle « due » et les seuils de vigilance", () => {
    expect(t).toContain(LIBELLE_VERSEMENT);
    expect(t).toContain(LIBELLE_COMMISSION_DUE);
    expect(t).toContain(sansInsecables(PIECES_DEMANDEES_LIBELLE));
    expect(t).toContain(sansInsecables(VERSEMENT_BLOQUE_LIBELLE));
  });
  it("ne dit jamais « le 5 du mois »", () => {
    expect(t).not.toMatch(/le 5 du mois/i);
  });
});
