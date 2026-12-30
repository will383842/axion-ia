/** Lot 6-H5 : le parcours, les totaux de l'onglet Activité et les gestes de l'en-tête par droit. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/admin/apporteurs/fiche/PhotoApporteur", () => ({
  PhotoApporteur: () => <span>[[PhotoApporteur]]</span>,
}));
vi.mock("../../RenvoyerLien", () => ({ RenvoyerLien: () => null }));
vi.mock("../../PourquoiMontantDeLaCommission", () => ({
  PourquoiMontantDeLaCommission: () => null,
}));
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviEnvoiContrat: async () => null,
}));

import { ActiviteDessin } from "../ActiviteDessin";
import { EnTeteDessin } from "../EnTeteDessin";
import { etapesDuParcours } from "../parcours";
import type { PropsEnTeteFicheApporteur } from "../../EnTeteFicheApporteur";

const commission = (o: Record<string, unknown>) => ({
  id: "c",
  activite: "Journée IA",
  palier: null,
  factureHtCents: 200000,
  montantCents: 50000,
  statut: "due",
  parrainage: false,
  creeAt: new Date("2026-11-20T09:00:00Z"),
  verseeAt: null,
  releveMois: null,
  autofactureAttenteMotif: null,
  ...o,
});

const fiche = {
  dossier: {
    id: "8a1c2f3e-1111-4222-8333-444455556666",
    statut: "signe",
    prenom: "Camille",
    nom: "Durand",
    email: "camille@exemple.test",
    telephone: "06 11 22 33 44",
    siren: "123456789",
    denomination: "Durand Conseil",
    signeParSocieteAt: new Date("2026-10-03T09:00:00Z"),
  },
  creeAt: new Date("2026-09-30T08:00:00Z"),
  entreprises: [
    {
      id: "e1",
      denomination: "Boulangerie des Tilleuls",
      siren: "552100554",
      statut: "confirmee",
      recueAt: new Date("2026-10-05T09:00:00Z"),
    },
  ],
  commissions: [
    commission({
      id: "c1",
      statut: "versee",
      creeAt: new Date("2026-10-10T09:00:00Z"),
      verseeAt: new Date("2026-11-12T09:00:00Z"),
    }),
    commission({ id: "c2" }),
  ],
  commissionsDuesCents: 50000,
  commissionsVerseesCents: 38000,
} as never;

describe("parcours", () => {
  it("les dates lues, la première étape sans date est en cours", () => {
    expect(etapesDuParcours(fiche).map((e) => [e.mot, e.etat])).toEqual([
      ["Contrat", "fait"],
      ["1re entreprise", "fait"],
      ["1re vente", "fait"],
      ["1er versement", "fait"],
    ]);
    const neuf = { ...(fiche as object), entreprises: [], commissions: [] } as never;
    expect(etapesDuParcours(neuf).map((e) => e.etat)).toEqual(["fait", "ici", "avenir", "avenir"]);
  });

  it("une commission de parrainage ou annulée n'est pas une vente", () => {
    const f = {
      ...(fiche as object),
      commissions: [commission({ parrainage: true }), commission({ statut: "annulee" })],
    } as never;
    expect(etapesDuParcours(f)[2]?.etat).toBe("ici");
  });
});

describe("activité", () => {
  it("les totaux de la fiche, les versées repliées, aucun montant recalculé", () => {
    const h = renderToStaticMarkup(
      <ActiviteDessin
        fiche={fiche}
        base="/fr/console/apporteurs"
        libelleCommission={{ versee: "Versée", due: "À verser" }}
        titreCommission={() => "Journée IA"}
        attente={() => null}
        jour={() => "10 oct. 2026"}
        tableEntreprises={<table />}
        affectations={<p>aucune</p>}
        nombreAffectations={0}
      />,
    );
    const t = h.replace(/[\u00a0\u202f]/g, " ");
    expect(t).toContain("500 €");
    expect(t).toContain("380 €");
    expect(t).toContain("1 versée : voir le détail");
    expect(t).toContain("Toutes les commissions");
    expect(t).toContain("Ajouter une entreprise présentée");
  });
});

describe("en-tête", () => {
  const props = (o: Partial<PropsEnTeteFicheApporteur>): PropsEnTeteFicheApporteur => ({
    fiche,
    statut: { libelle: "Signé", ton: "success" },
    retire: false,
    voitPii: true,
    peutAgir: true,
    lienPhoto: null,
    peutPhoto: true,
    voitEspace: true,
    onglet: "activite",
    adminPrefix: "console",
    principale: { libelle: "Vérifier le dossier", href: "/x" },
    derniereConnexion: null,
    baseEmailsEnvoyes: null,
    ...o,
  });
  const rendre = async (p: PropsEnTeteFicheApporteur) =>
    renderToStaticMarkup(await EnTeteDessin(p));

  it("contacts, espace et action pour qui en a le droit", async () => {
    const h = await rendre(props({}));
    expect(h).toContain('href="tel:0611223344"');
    expect(h).toContain('href="mailto:camille@exemple.test"');
    expect(h).toContain("Voir son espace");
    expect(h).toContain("Vérifier le dossier");
  });

  it("sans droit sur les données : ni téléphone, ni e-mail, ni photo", async () => {
    const h = await rendre(props({ voitPii: false, voitEspace: false }));
    expect(h).not.toContain("tel:");
    expect(h).not.toContain("mailto:");
    expect(h).not.toContain("[[PhotoApporteur]]");
    expect(h).not.toContain("Voir son espace");
  });

  it("sans droit d'agir, le geste d'un dossier non signé est caché", async () => {
    const aVerifier = {
      ...(fiche as { dossier: object }),
      dossier: { ...(fiche as { dossier: object }).dossier, statut: "a_verifier" },
    } as never;
    expect(await rendre(props({ fiche: aVerifier, peutAgir: false }))).not.toContain(
      "Vérifier le dossier",
    );
  });
});
