// VUE COMMISSIONS (2-H4a), style B. ARGENT AFFICHÉ : le bloc de tête ne calcule rien, il montre le seul grand
// montant servi par le serveur. Trois cas recalculés à la main, puis le gel et le signe de chaque repli.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const h = vi.hoisted(() => ({ changer: null as null | ((l: string[]) => string[]) }));
vi.mock("@/features/apporteurs-reseau/grille-reference", async (original) => {
  const m = await original<typeof import("@/features/apporteurs-reseau/grille-reference")>();
  return {
    ...m,
    grilleDeReference: () =>
      m.grilleDeReference().map((t) => ({
        ...t,
        lignes: t.lignes.map((l) => ({ cellules: h.changer?.([...l.cellules]) ?? l.cellules })),
      })),
  };
});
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

describe("la grille résumée garde ses conditions", () => {
  const grille = (sousContrat: boolean) =>
    renderToStaticMarkup(
      <VueGrilleV10 dossier={dossier} contexte={contexte} sousContrat={sousContrat} />,
    );
  it("assiette, remise et « à partir du contrat 2.8 » lisibles sans rien ouvrir", () => {
    const html = grille(true);
    const visible = html.slice(0, html.indexOf('id="par-prestation"'));
    for (const t of [
      "du montant hors taxes facturé",
      "En cas de remise",
      "à partir du contrat 2.8",
    ])
      expect(visible).toContain(t);
    expect(visible).not.toContain("Prestations non commissionnées");
    expect(visible).toContain("Maintenance");
  });
  it("une seule ligne qui diffère : son bloc disparaît, le détail la montre", () => {
    h.changer = (l) =>
      l[0] === "Audit ciblé" || (l[0] === "Formation par secteur" && l[1] === "2 jours")
        ? [...l.slice(0, -1), "77 %"]
        : l;
    const html = grille(true);
    h.changer = null;
    const visible = html.slice(0, html.indexOf('id="par-prestation"'));
    expect(visible).not.toContain(">30 %<");
    expect(visible).not.toContain("2 jours");
    expect(visible).toContain(">15 %<");
    expect(visible).toContain("1 jour");
    expect(html).toContain("77 %");
  });
  it("contrat terminé : sans résumé, le détail est ouvert", () => {
    expect(grille(false).match(/<details[^>]* open=""/g)).toHaveLength(2);
  });
});

describe("versement à venir : l'essentiel, le reste dans un repli", () => {
  it("facture et date visibles ; TVA et avoirs repliés, jamais perdus", () => {
    const html = rendre(vue([ligne("0001")], false));
    const carte = html.slice(html.indexOf("Ce que contient ce versement"));
    const avant = carte.slice(0, carte.indexOf("<details"));
    expect(avant).toContain("AXI-APP-2026-0001");
    expect(avant).not.toContain("293 B");
    expect(carte).toContain("293 B");
    expect(carte).toContain("après déduction des avoirs");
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
