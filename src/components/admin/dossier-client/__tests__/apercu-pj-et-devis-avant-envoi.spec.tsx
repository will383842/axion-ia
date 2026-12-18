/**
 * Avant « Envoyer » : chaque pièce jointe et chaque devis du client s'ouvrent d'un clic (2026-12-18).
 * Rien n'est envoyé d'ici : les actions sont simulées.
 */

import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  suivi: vi.fn(),
  questionnaire: vi.fn(),
  reponses: vi.fn(() => [] as unknown[]),
  copies: vi.fn(() => [] as unknown[]),
}));

vi.mock("@/features/questionnaire-preaudit/actions", () => ({
  arreterRelancesAction: vi.fn(),
  cloreQuestionnaireAction: vi.fn(),
  demanderEssaiAction: vi.fn(),
  deposerQuestionnaireAction: vi.fn(),
  envoyerQuestionnaireAction: vi.fn(),
  enregistrerGabaritInvitationAction: vi.fn(),
  marquerQuestionnaireLuAction: vi.fn(),
  ecarterReponsesMembreAction: vi.fn(),
  effacerReponsesMembreAction: vi.fn(),
}));
vi.mock("@/features/questionnaire-preaudit/serveur", () => ({
  cheminEssaiPreaudit: () => "/questionnaire/preaudit/x/y?essai=1",
  // Même règle que le module réel : ni clos, ni expiré.
  essaiPermis: (q: { closLe: Date | null; expireLe: Date | null }) =>
    q.closLe === null && (q.expireLe === null || q.expireLe.getTime() > Date.now()),
  lireDeLaRencontre: m.questionnaire,
  lireReponses: async () => m.reponses(),
  libellesDuQuestionnaire: async () => ({
    normal: new Map([["dat_fai", "Votre abonnement internet"]]),
    it: new Map(),
  }),
}));
vi.mock("@/features/questionnaire-preaudit/gabarit-invitation", () => ({
  lireGabaritBase: async () => ({ objet: null, corps: null }),
}));
vi.mock("@/features/questionnaire-preaudit/copies-envoyees", () => ({
  lireCopiesInvitation: async () => m.copies(),
}));
vi.mock("@/features/questionnaire-preaudit/suivi-console", () => ({ lireSuivi: m.suivi }));
vi.mock("@/features/questionnaire-preaudit/envoyer", () => ({
  apercuEnvoi: async () => ({ subject: "Votre questionnaire avant audit", html: "<p>x</p>" }),
  apercusSuivi: async () => [
    {
      libelle: "Rappel 1",
      email: { subject: "Votre questionnaire vous attend", html: "<p>r</p>" },
    },
  ],
}));

import { QuestionnairePreaudit } from "@/components/admin/dossier-client/QuestionnairePreaudit";

const Q = {
  id: "11111111-1111-4111-8111-111111111111",
  ref: "Q-1",
  creeLe: new Date("2026-10-25T08:00:00Z"),
  envoyeLe: null,
  luLe: null,
  closLe: null,
  expireLe: null,
};

const rendre = async (devis: boolean) =>
  render(
    await QuestionnairePreaudit({
      rencontreId: "22222222-2222-4222-8222-222222222222",
      peutDeposer: true,
      titulaire: { nom: "Sam Martin", email: "sam@exemple-fictif.fr" },
      debutPrevu: new Date("2099-11-06T07:30:00Z"),
      societe: "Société fictive",
      fiches: {
        joignables: [{ cle: "fiche-a", id: "a", titre: "Fiche A", detail: "A4 1 page" }],
        cochees: ["fiche-a"],
        pieces: [{ cle: "fiche-a", titre: "Fiche A", taille: 2048 }],
        erreur: null,
      },
      ...(devis
        ? {
            devis: [
              {
                id: "d1",
                numero: "AXI-DEV-2026-001",
                statut: "brouillon",
                montantHtCents: 150000,
                ficheHref: "/fr/x/qualiopi/devis/d1",
                pdfHref: "/api/qualiopi/devis/d1/apercu",
              },
              {
                id: "d2",
                numero: "AXI-DEV-2026-002",
                statut: "refuse",
                montantHtCents: 0,
                ficheHref: "/fr/x/qualiopi/devis/d2",
                pdfHref: null,
              },
            ],
          }
        : {}),
      apercu: { email: "sam@exemple-fictif.fr", prenom: "Sam", date: "2099-11-06T08:30" },
    }),
  );

beforeEach(() => {
  process.env["QUESTIONNAIRE_AVANT_AUDIT_ENABLED"] = "true";
  delete process.env["QUESTIONNAIRE_RELANCES_ENABLED"];
  m.questionnaire.mockResolvedValue(Q);
  m.suivi.mockResolvedValue(null);
  m.copies.mockReturnValue([]);
});

describe("ouvrir les pièces jointes et les devis avant d'envoyer", () => {
  it("un lien « Ouvrir » à côté de la case ET dans la liste des pièces jointes", async () => {
    const { container } = await rendre(false);
    const liens = [
      ...container.querySelectorAll<HTMLAnchorElement>(
        'a[href="/api/admin/questionnaire-fiches/fiche-a"]',
      ),
    ];
    expect(liens).toHaveLength(2);
    for (const a of liens) {
      expect(a.textContent).toBe("Ouvrir");
      expect(a.target).toBe("_blank");
      expect(a.rel).toContain("noopener");
    }
  });
  it("le bloc « Devis de ce client » liste numéro, statut, montant HT et liens", async () => {
    const { container } = await rendre(true);
    const bloc = container.querySelector('[data-bloc="devis-du-client"]');
    expect(bloc).not.toBeNull();
    expect(bloc!.textContent).toContain("AXI-DEV-2026-001");
    expect(bloc!.textContent).toContain("brouillon");
    expect(bloc!.textContent).toContain("HT");
    expect(bloc!.querySelector('a[href="/fr/x/qualiopi/devis/d1"]')).not.toBeNull();
    expect(bloc!.querySelector('a[href="/api/qualiopi/devis/d1/apercu"]')).not.toBeNull();
    expect(bloc!.querySelectorAll("a")).toHaveLength(3);
  });
  it("sans devis, le bloc n'est pas affiché", async () => {
    const { container } = await rendre(false);
    expect(container.querySelector('[data-bloc="devis-du-client"]')).toBeNull();
  });
});
