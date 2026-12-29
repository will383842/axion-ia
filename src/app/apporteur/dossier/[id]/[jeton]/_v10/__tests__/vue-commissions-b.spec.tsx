// VUE COMMISSIONS (2-H4a), style B. ARGENT AFFICHÉ : le bloc de tête ne calcule rien, il montre le seul grand
// montant servi par le serveur. Trois cas recalculés à la main, puis le gel et le signe de chaque repli.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type EspaceCommissionsVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

import { VueFacturesV10 } from "../VueFacturesV10";
import { VueGrilleV10 } from "../VueGrilleV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";

const MOI = "a1";
const PAYE = new Date("2026-12-03T10:00:00Z");
const contexte = { mode: "apporteur", base: "/x", id: "d1", jeton: "j1" } as never;
const dossier = { id: "d1", prenom: "Camille" };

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

const vue = (
  commissions: CommissionLue[],
  mensuel: boolean,
  payes: Record<string, Date> = {},
): EspaceCommissionsVue =>
  assemblerEspaceCommissions({
    apporteurId: MOI,
    regimeTva: "franchise_293b",
    maintenant: new Date("2027-01-05T10:00:00Z"),
    presentations: commissions.map((c) => ({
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
    ...(mensuel
      ? {
          versementMensuel: {
            auDix: false,
            paiements: new Map(commissions.map((c) => [c.autofactureNumero!, payes[c.id] ?? PAYE])),
          },
        }
      : {}),
  });

const rendre = (v: EspaceCommissionsVue) =>
  renderToStaticMarkup(
    <VueMesCommissionsV10 dossier={dossier} contexte={contexte} vue={v} releves={[]} sousContrat />,
  );
/** Le texte du seul grand montant de l'écran. */
const geants = (html: string): string[] =>
  [...html.matchAll(/data-taille="geant">([^<]*)</g)].map((m) => m[1]!.replace(/\s/g, " "));

describe("un seul grand montant, recalculé à la main", () => {
  it("cas 1 : 400,00 et 250,50 payés le même mois, 99,00 le mois suivant : 650,50", () => {
    const v = vue(
      [
        ligne("0001", { montantCents: 40_000 }),
        ligne("0002", { montantCents: 25_050 }),
        ligne("0003", { montantCents: 9_900 }),
      ],
      true,
      { c0003: new Date("2027-01-04T10:00:00Z") },
    );
    expect(geants(rendre(v))).toEqual(["650,50 €"]);
  });

  it("cas 2 : commission 1 000,00 et prime 500,00 du même mois : 1 500,00", () => {
    const v = vue(
      [
        ligne("0001", { montantCents: 100_000 }),
        ligne("0002", { montantCents: 50_000, activite: "prime_challenge" }),
      ],
      true,
    );
    expect(geants(rendre(v))).toEqual(["1 500,00 €"]);
  });

  it("cas 3 : sans versement mensuel, 500,00 et 250,00 : le premier virement seul, jamais 750,00", () => {
    const v = vue([ligne("0001"), ligne("0002", { montantCents: 25_000 })], false);
    const html = rendre(v);
    expect(geants(html)).toEqual(["500,00 €"]);
    expect(html).not.toContain("750,00");
    expect(html).toContain("250,00");
  });
});

describe("gel", () => {
  it.each(["a_confirmer", "confirmee"] as const)("%s : ni montant promis ni date", (gel) => {
    const v = vue([ligne("0001")], true);
    const html = rendre({ ...v, virementsGeles: gel });
    expect(geants(html)).toEqual([]);
    expect(html).not.toContain("data-prochain-versement");
    expect(html).not.toContain("sb-date");
    expect(html).toContain("compte bancaire");
  });
});

describe("chaque bloc replié porte un signe d'ouverture", () => {
  const v = vue([ligne("0001")], true);
  it.each([
    ["commissions", rendre(v)],
    [
      "factures",
      renderToStaticMarkup(
        <VueFacturesV10
          dossier={dossier}
          contexte={contexte}
          vue={{
            ...v,
            entreprises: v.entreprises.map((e) => ({
              ...e,
              commissions: e.commissions.map((c) => ({
                ...c,
                etat: "versee" as const,
                verseeLe: PAYE,
              })),
            })),
          }}
          releves={[]}
          montants={new Map()}
        />,
      ),
    ],
    [
      "grille",
      renderToStaticMarkup(<VueGrilleV10 dossier={dossier} contexte={contexte} sousContrat />),
    ],
  ])("%s", (_n, html) => {
    // Les replis de la page seulement : ceux du cadre ne sont pas de ce lot.
    const main = html.slice(html.indexOf('id="contenu"'), html.indexOf("</main>"));
    const resumes = [...main.matchAll(/<summary[\s\S]*?<\/summary>/g)].map((m) => m[0]);
    expect(resumes.length).toBeGreaterThan(0);
    for (const r of resumes) expect(r).toContain("data-signe");
  });
});
