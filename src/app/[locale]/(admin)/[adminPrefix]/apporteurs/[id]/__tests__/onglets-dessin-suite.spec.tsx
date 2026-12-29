/**
 * Lot 6-H6 : les onglets « Échanges », « Page web » et « Fin de contrat » au nouveau dessin.
 * Réglage éteint : les blocs d'aujourd'hui, seuls. Allumé : mêmes blocs et mêmes gestes, plus les
 * repères ; « Répondu » reste réservé à qui peut agir ; aucune donnée absente n'est affichée.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ refus: null as string | null, panneEmails: false }));

vi.mock("@/components/admin/apporteurs/fiche/EmailsEnvoyesApporteur", () => ({
  EmailsEnvoyesApporteur: () => <span>[[EmailsEnvoyes]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/HistoriqueEmails", () => ({
  HistoriqueEmails: () => <span>[[HistoriqueEmails]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/DocumentsRemis", () => ({
  DocumentsRemis: () => <span>[[DocumentsRemis]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocRendezVousCalendly", () => ({
  BlocRendezVousCalendly: () => <span>[[RendezVous]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageEquipe", () => ({
  BlocPageEquipe: () => <span>[[BlocPageEquipe]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[PageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/FinDeVieEtVigilance", () => ({
  FinDeVie: () => <span>[[FinDeVie]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: () => <span>[[Retrait]]</span>,
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  etatSuppression: async () => ({ effaceLe: null }),
  refusSuppression: () => m.refus,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({}));
vi.mock("@/features/admin-emails/emails-de-l-apporteur", () => ({
  lireEmailsEnvoyesDeLApporteur: async () => ({ emails: [], tronque: false, panne: false }),
}));
vi.mock("@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche", () => ({
  lireRendezVousCalendlyDeLaFiche: async () => ({
    etat: "rattaches",
    rendezVous: [{ statut: "a_venir" }, { statut: "passe" }],
  }),
}));
vi.mock("@/features/apporteurs-reseau/documents-annexes-console", () => ({
  lireDocumentsRemisDeLApporteur: async () => ({ documents: [], panne: false }),
}));
vi.mock("@/features/apporteurs-reseau/messages-recus", () => ({
  lireMessagesRecus: async () => [
    {
      id: "msg1",
      source: "demande_aide",
      recuLe: new Date("2026-12-28T17:12:00Z"),
      objet: "Mon versement",
      extrait: "Sera-t-il là en janvier ?",
      automatique: false,
      traiteLe: null,
    },
  ],
}));
vi.mock("@/features/apporteurs-reseau/actions-messages", () => ({
  marquerMessageReponduAction: async () => {},
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  lireHistoriqueEmailsApporteurDetail: async () => {
    if (m.panneEmails) throw new Error("panne");
    return { emails: [{}, {}, {}], tronque: false, adresses: [] };
  },
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-console", () => ({
  lirePageEquipeDeLApporteur: async () => ({ etat: "en_ligne", photo: "a_valider" }),
  lireFichesEquipeALier: async () => [],
}));
vi.mock("@/server/auth/habilitations", () => ({ peutVoirPhotoApporteur: () => true }));

import { OngletEchanges } from "../_onglets/echanges";
import { OngletFin } from "../_onglets/fin";
import { OngletWeb } from "../_onglets/web";

const fiche = {
  dossier: { id: "a1", statut: "signe", email: "a@exemple.test" },
  submissionId: "s1",
  commissions: [
    {
      id: "c1",
      statut: "versee",
      montantCents: 50000,
      verseeAt: new Date("2026-11-01"),
      creeAt: new Date("2026-10-01"),
      parrainage: false,
      activite: "Journée IA",
    },
  ],
} as never;

const allumer = () => {
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
};

const echanges = async (o: { peutAgir?: boolean; voitPii?: boolean; voitEmails?: boolean } = {}) =>
  renderToStaticMarkup(
    await OngletEchanges({
      fiche,
      adminPrefix: "x",
      voitPii: o.voitPii ?? true,
      voitEmails: o.voitEmails ?? true,
      voitContratEtPieces: true,
      peutAgir: o.peutAgir ?? true,
      v10: true,
    }),
  );
const web = async () =>
  renderToStaticMarkup(
    <>{await OngletWeb({ fiche, adminPrefix: "x", voitEmails: true, role: "admin" })}</>,
  );
const fin = async () =>
  renderToStaticMarkup(
    await OngletFin({
      fiche,
      retireAt: null,
      nomComplet: "Camille Roux",
      messages: {},
      ficheHref: "/x",
      resiliationNotifiee: null,
    }),
  );

afterEach(() => {
  vi.unstubAllEnvs();
  m.refus = null;
  m.panneEmails = false;
});

describe("réglage éteint : rien du nouveau dessin", () => {
  it("les trois onglets gardent les blocs d'aujourd'hui", async () => {
    expect(await echanges()).not.toContain("Rendez-vous à venir");
    expect(await web()).toBe("<span>[[BlocPageEquipe]]</span>");
    const f = await fin();
    expect(f).not.toContain("Reprendre une somme");
    expect(f).toContain("[[FinDeVie]]</span><span>[[PageProvisoire]]</span><span>[[Retrait]]");
  });
});

describe("réglage allumé", () => {
  it("Échanges : bulles, repères lus et blocs gardés ; « Répondu » avec le droit d'agir", async () => {
    allumer();
    const h = await echanges();
    for (const t of [
      "Mon versement",
      "À répondre",
      "Marquer « Répondu »",
      "E-mails envoyés",
      "Rendez-vous à venir",
      "[[RendezVous]]",
      "[[HistoriqueEmails]]",
      "[[EmailsEnvoyes]]",
    ]) {
      expect(h).toContain(t);
    }
    expect(h).toContain(">3</span>");
    expect(h).toContain(">1</span>");
    expect(h).not.toContain("Déjà répondu");
    expect(await echanges({ peutAgir: false })).not.toContain("Marquer « Répondu »");
  });

  it("Échanges : sans droit sur les messages ni les e-mails, rien ne fuit ; panne sans nombre", async () => {
    allumer();
    expect(await echanges({ voitPii: false, voitEmails: false })).toContain("réservé");
    const sansPii = await echanges({ voitPii: false });
    expect(sansPii).not.toContain("Mon versement");
    m.panneEmails = true;
    const panne = await echanges();
    expect(panne).toContain('<details class="carte group" open');
    expect(panne).not.toContain('doux">E-mails envoyés');
  });

  it("Page web : état de la page et de la photo, gestes ouverts quand une photo attend", async () => {
    allumer();
    const h = await web();
    expect(h).toContain("En ligne");
    expect(h).toContain("À valider");
    expect(h).toContain("open");
    expect(h).toContain("[[BlocPageEquipe]]");
  });

  it("Fin de contrat : trois repères, ancres, blocs gardés ; un geste impossible n'a pas de lien", async () => {
    allumer();
    const h = await fin();
    for (const t of [
      'href="#fin-de-contrat"',
      'href="#resiliation"',
      'href="#place-dans-le-reseau"',
      "[[FinDeVie]]",
      "[[PageProvisoire]]",
      "[[Retrait]]",
    ]) {
      expect(h).toContain(t);
    }
    m.refus = "Contrat en cours.";
    const refus = await fin();
    expect(refus).not.toContain('href="#place-dans-le-reseau"');
    expect(refus).toContain("Impossible");
    expect(refus).toContain("Contrat en cours.");
  });
});
