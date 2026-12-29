// Lot 6-H11 — gagnants au nouveau dessin : la page est coupée par le circuit des lots, la mise en
// page s'essaie donc seule.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { VueGagnants } from "../VueGagnants";
import type { LigneRecompense } from "../donnees";

const ligne = (statut: string, plus: Partial<LigneRecompense> = {}): LigneRecompense => ({
  id: `l-${statut}`,
  lotId: "lot",
  nom: "Camille Inventée",
  challengeId: "c1",
  challenge: "Essai",
  niveau: 1,
  nbJournees: 2,
  atteintLe: "2027-03-20",
  type: "objet",
  libelle: "Tablette",
  montantHtCents: 45000,
  statut,
  statutPrime: "validee",
  choisiLe: "2027-03-21",
  commandeLe: null,
  remisLe: null,
  fournisseur: null,
  factureNumero: null,
  coutReelCents: null,
  adresse: null,
  alertes: [],
  ...plus,
});

const rendre = (lignes: LigneRecompense[], gestes: React.ReactNode = null) =>
  renderToStaticMarkup(
    <VueGagnants
      lignes={lignes}
      historiqueDe={() => [{ cle: "h", texte: "Commandé : saisi le 22/03/2027" }]}
      gestesDe={() => gestes}
      filtre={<p>filtre</p>}
      retour="Commande enregistrée."
      erreur={null}
      nbAlertes={0}
    />,
  );

describe("gagnants au nouveau dessin", () => {
  it("un lot : son parcours, son historique et ses gestes", () => {
    const html = rendre([ligne("commande", { commandeLe: "2027-03-22" })], <button>G</button>);
    expect(html).toContain("Où en est le lot");
    expect(html).toContain("22/03/2027");
    expect(html).toContain("Agir sur le lot");
    expect(html).toContain("Commande enregistrée.");
  });

  it("une prime en argent : ni parcours ni geste", () => {
    const html = rendre([ligne("validee", { lotId: null, type: "argent" })]);
    expect(html).not.toContain("Où en est le lot");
    expect(html).not.toContain("Agir sur le lot");
  });

  it("rien : on le dit", () => {
    expect(rendre([])).toContain("Aucune récompense pour ces critères.");
  });
});
