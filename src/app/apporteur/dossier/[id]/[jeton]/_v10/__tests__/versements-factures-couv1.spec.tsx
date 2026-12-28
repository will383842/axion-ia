// Lot ESPACE COUV 1 : un seul « prochain versement », les virements gelés, la facture refusée, la date du
// contrat au 10, le mot « Journée IA » et la carte par mois versé. Versement mensuel allumé compris.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { LigneCommission } from "../commissions/LigneCommission";
import {
  argentEnAttente,
  commissionLue,
  prochainVersement,
  sansDatesSiGel,
} from "../commissions/prochain-versement";
import { versementsParMois } from "../factures/versements-par-mois";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";

const MOI = "a1";
const AUTRE = "a2";
const MAINTENANT = new Date("2027-01-05T10:00:00Z");
const PAYE = new Date("2026-12-03T10:00:00Z");
const contexte = { mode: "apporteur", base: "/x", id: "d1", jeton: "j1" } as never;
const texte = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const ligne = (n: string, sur: Partial<CommissionLue> = {}): CommissionLue => ({
  id: `c${n}`,
  presentationId: `p${n}`,
  presentationApporteurId: MOI,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: `AXI-APP-2026-${n}`,
  autofactureEmiseAt: PAYE,
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: PAYE,
  ...sur,
});

const vue = (commissions: CommissionLue[]): EspaceCommissionsVue =>
  assemblerEspaceCommissions({
    apporteurId: MOI,
    regimeTva: "franchise_293b",
    maintenant: MAINTENANT,
    presentations: commissions
      .filter((c) => c.presentationApporteurId === MOI)
      .map((c) => ({
        id: c.presentationId!,
        denomination: `Entreprise ${c.id}`,
        recueAt: new Date("2026-10-01T10:00:00Z"),
        statut: "confirmee",
        contactEnvoyeAt: null,
        protegeeJusquAt: null,
      })),
    reservations: [],
    commissions,
    tronque: false,
    echeancesContrat: new Map(
      commissions.map((c) => [c.autofactureNumero!, new Date("2027-01-10T10:00:00Z")]),
    ),
    versementMensuel: {
      auDix: true,
      paiements: new Map(commissions.map((c) => [c.autofactureNumero!, PAYE])),
    },
  });

const rendre = (v: EspaceCommissionsVue) =>
  texte(
    renderToStaticMarkup(
      <VueMesCommissionsV10
        dossier={{ id: "d1", prenom: "Camille" }}
        contexte={contexte}
        vue={v}
        releves={[]}
        sousContrat={false}
      />,
    ),
  );

describe("versement mensuel allumé : deux factures du même mois, contrat au 10", () => {
  const deux = () => vue([ligne("0001"), ligne("0002")]);

  it("un seul grand montant, le total du mois, le même que celui de l'accueil", () => {
    const v = deux();
    expect(prochainVersement(v, MAINTENANT)?.htCents).toBe(100_000);
    expect(v.virements.map((x) => x.duProchain)).toEqual([true, true]);
    const t = rendre(v);
    expect(t).toContain("Ce que contient ce versement");
    expect(t).toMatch(/Prochain versement 1[\s\u00a0\u202f]000,00 €/);
    expect(t).not.toContain("Virement à venir");
  });

  it("la date au 10 s'écrit sur la ligne, même au-delà de 30 jours", () => {
    expect(rendre(deux())).toContain("10 janvier 2027");
  });

  it("virements gelés : la phrase, plus aucune date ni virement, les commissions restent", () => {
    const gelee = { ...deux(), virementsGeles: true as const };
    expect(argentEnAttente(gelee)).toBe(true);
    expect(sansDatesSiGel(gelee).virements).toEqual([]);
    const t = rendre(gelee);
    expect(t).toContain("vos virements sont en attente de notre réponse");
    expect(t).not.toContain("10 janvier 2027");
    expect(t).not.toContain("Prochain versement");
    expect(t).toContain("Entreprise c0001");
  });

  it("virements gelés : l'explication d'une prime reste retrouvée par sa ligne", () => {
    const gelee = { ...deux(), virementsGeles: true as const };
    const lue = gelee.entreprises[0]!.commissions[0]!;
    const copie = sansDatesSiGel(gelee).entreprises[0]!.commissions[0]!;
    expect(copie).not.toBe(lue);
    expect(commissionLue(copie)).toBe(lue);
  });

  it("deux apporteurs : la ligne de l'autre n'entre ni dans le montant ni à l'écran", () => {
    const v = vue([ligne("0001"), ligne("0009", { presentationApporteurId: AUTRE })]);
    expect(rendre(v)).not.toContain("Entreprise c0009");
    expect(v.entreprises).toHaveLength(1);
  });
});

describe("facture refusée, Journée IA et mois versés", () => {
  it("facture refusée : le motif simple, l'adresse, et ce que la facture doit contenir", () => {
    const t = texte(
      renderToStaticMarkup(
        <LigneCommission
          contexte={contexte}
          entreprise={null}
          c={{
            cle: "h0",
            nature: "Prime exceptionnelle",
            prime: true,
            montantCents: 8_800,
            etat: "facture_a_envoyer",
            numeroFacture: null,
            factureLe: null,
            echeanceLe: null,
            verseeLe: null,
            numeroAvoir: null,
            factureRefusee: { motif: "tva" },
          }}
        />,
      ),
    );
    expect(t).toContain("Votre facture est à refaire : la TVA n'est pas la bonne.");
    expect(t).toContain("contact@axion-ia.com");
    expect(t).toContain("Ce que votre facture doit contenir");
  });

  it("le produit de la règle nomme la ligne, avec le jour du paiement", () => {
    const t = texte(
      renderToStaticMarkup(
        <LigneCommission
          contexte={contexte}
          entreprise={{
            denomination: "Scierie Fictive",
            presenteeLe: PAYE,
            etat: "validee",
            jusquAu: null,
            valideeLe: null,
          }}
          c={{
            cle: "c0",
            nature: null,
            montantCents: 8_800,
            etat: "due",
            numeroFacture: null,
            factureLe: null,
            echeanceLe: null,
            verseeLe: null,
            numeroAvoir: null,
            pourquoi: {
              produit: "Journée IA",
              paiementIntegralLe: PAYE,
              regle: "r",
              montantCents: 8_800,
              motif: null,
              verseLe: null,
            },
          }}
        />,
      ),
    );
    expect(t).toContain("Journée IA");
    expect(t).toContain("Payée par le client le 3 décembre 2026.");
  });

  it("un mois versé : ses factures et le total figé du relevé, sans addition", () => {
    const v = vue([
      ligne("0001", { statut: "versee", verseeAt: new Date("2027-01-04T10:00:00Z") }),
      ligne("0002", { statut: "versee", verseeAt: new Date("2027-01-04T11:00:00Z") }),
    ]);
    const releve = {
      numero: "REL-2027-01-0001",
      periode: "2027-01",
      rang: 0,
      envoyeAt: null,
      viresTtcCents: 12_345,
    };
    const r = versementsParMois(v, [releve]);
    expect(r.mois).toHaveLength(1);
    expect(r.mois[0]!.dates).toHaveLength(1);
    expect(r.mois[0]!.factures).toEqual(["AXI-APP-2026-0001", "AXI-APP-2026-0002"]);
    expect(r.mois[0]!.releve?.viresTtcCents).toBe(12_345);
    expect(r.autresReleves).toEqual([]);
  });
});
