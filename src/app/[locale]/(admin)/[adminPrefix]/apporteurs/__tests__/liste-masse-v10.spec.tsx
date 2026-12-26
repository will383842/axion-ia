// Console V10, actions groupées à l'écran : cases et barre seulement là où un geste existe.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  NouvelApporteurForm: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/ProposerAvenantATous", () => ({
  ProposerAvenantATous: () => null,
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation-groupee", () => ({
  envoyerInvitationsSelectionFormAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIBELLE_STATUT_APPORTEUR: { dossier_en_cours: "Dossier en cours", a_verifier: "À vérifier" },
}));

import { lireCriteres } from "@/components/admin/apporteurs/v10/criteres-liste";
import { ListeApporteursV10 } from "@/components/admin/apporteurs/v10/ListeApporteursV10";

const ID = "00000000-0000-4000-8000-000000000001";
const ligne = (id: string, statut: "dossier_en_cours" | "a_completer" | "a_verifier") => ({
  id,
  nom: `Nom fictif ${id.slice(-1)}`,
  statut,
  denomination: null,
  entreprises: 0,
  commissionsDuesCents: 0,
  commissionsVerseesCents: 0,
  creeAt: new Date("2026-01-05T10:00:00Z"),
  signeParSocieteAt: null,
  piecesAJuger: 0,
});

const rendre = (
  onglet: string,
  admin = true,
  refus?: string,
  statut: "dossier_en_cours" | "a_completer" = "dossier_en_cours",
) =>
  renderToStaticMarkup(
    <ListeApporteursV10
      base="/fr/admin/apporteurs"
      adminPrefix="admin"
      onglet={{ cle: onglet, libelle: onglet, statuts: [] }}
      onglets={[]}
      compte={() => 0}
      commissionsDuesCents={0}
      criteres={lireCriteres({})}
      vues={{ liste: [], enregistrer: async () => {}, retirer: async () => {} }}
      total={2}
      page={1}
      pages={1}
      lignes={[ligne(ID, statut), ligne(ID.replace(/1$/, "2"), "a_verifier")]}
      avenants={{}}
      pagesEquipe={{}}
      groupe={false}
      identiteSeulement={false}
      masse={admin ? async () => {} : undefined}
      retour={{ refus }}
    />,
  );

describe("liste V10 : actions groupées", () => {
  it("onglet « Dossier en cours » : une case par dossier jamais signé, et la barre", () => {
    const html = rendre("en_cours");
    expect(html.match(/form="actions-masse"/g)).toHaveLength(1);
    expect(html).toContain("Classer les dossiers cochés");
    expect(html).toContain('name="motif"');
  });

  it("une ligne « À compléter » n'a pas de case", () => {
    const html = rendre("en_cours", true, undefined, "a_completer");
    expect(html).not.toContain('name="ids"');
  });

  it("onglet « Retirés » : remettre, sans motif, et le rappel automatique est annoncé", () => {
    const html = rendre("retires");
    expect(html).toContain("rappel automatique");
    expect(html).toContain("Remettre les dossiers cochés");
    expect(html).not.toContain('name="motif"');
  });

  it("ni case ni barre : onglet sans geste, ou rôle non administrateur", () => {
    for (const html of [rendre("actifs"), rendre("a_verifier"), rendre("en_cours", false)]) {
      expect(html).not.toContain("actions-masse");
      expect(html).not.toContain('name="ids"');
    }
  });

  it("aucun bouton d'argent ou d'envoi dans la barre", () => {
    const barre = /<form id="actions-masse"[\s\S]*?<\/form>/.exec(rendre("en_cours"))![0];
    expect(barre).not.toMatch(/virement|vers[ée]|valider|payer|prime|envoyer|effacer|supprimer/i);
  });

  it("nomme chaque dossier refusé avec son motif", () => {
    const html = rendre("en_cours", true, `${ID}.engage,n-importe-quoi`);
    expect(html).toContain("Dossiers refusés");
    expect(html).toMatch(/Nom fictif 1<\/a> : contrat signé/);
  });
});

describe("liste V10 : lien d'export", () => {
  it("présent pour un administrateur avec les critères de la liste, absent sinon", () => {
    expect(rendre("actifs")).toContain('href="/fr/admin/apporteurs/export?onglet=actifs"');
    expect(rendre("actifs", false)).not.toContain("/export");
    // Session expirée : sans `download`, la page de connexion s'ouvre au lieu d'être enregistrée.
    expect(rendre("actifs")).not.toMatch(/<a [^>]*\bdownload\b/);
  });
});
