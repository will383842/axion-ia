/** Fiche apporteur : le bloc de l'avenant d'appel, rendu seulement si l'interrupteur est allumé. */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/avenant-page/console-actions-appel", () => ({
  proposerAvenantAppelAction: async () => undefined,
  retirerPropositionAvenantAppelAction: async () => undefined,
  renvoyerConfirmationAvenantAppelAction: async () => undefined,
  enregistrerFinAvenantAppelAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/console-actions", () => ({
  proposerAvenantPageAction: async () => undefined,
  retirerPropositionAvenantPageAction: async () => undefined,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition-appel", () => ({
  MESSAGES_AVENANT_APPEL: {
    v1Propose: "retirez-la d'abord",
    v1Accepte: "se traite à la main",
  },
  MOTIF_FIN_MAX: 500,
}));

import { BlocAvenantAppel } from "../BlocAvenantAppel";
import { BlocAvenantPage } from "../BlocAvenantPage";

const ID = "11111111-1111-4111-8111-111111111111";
const base = {
  actif: true,
  eligible: true,
  motifNonEligible: null,
  ligne: null,
  v1Active: null,
  notification: null,
} as const;
const ligne = (statut: string, extra: Record<string, unknown> = {}) =>
  ({
    id: "l",
    apporteurId: ID,
    version: "option-appel-v1",
    texte: "t",
    texteSha256: "h",
    statut,
    proposeAt: new Date("2026-12-01T10:00:00Z"),
    accepteAt: null,
    declineAt: null,
    retireAt: null,
    preuve: null,
    pdfCle: null,
    ...extra,
  }) as never;

describe("BlocAvenantAppel", () => {
  it("éligible, rien d'actif : « Proposer » actif", () => {
    const html = renderToStaticMarkup(<BlocAvenantAppel apporteurId={ID} vue={{ ...base }} />);
    expect(html).toContain("non proposé");
    expect(html).toMatch(/<button type="submit"[^>]*>Proposer l&#x27;option d&#x27;appel/);
    expect(html).not.toMatch(/disabled=""[^>]*>Proposer/);
  });

  it("demandes-page-v1 en attente : « Proposer » grisé et la consigne de retrait", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel apporteurId={ID} vue={{ ...base, v1Active: "propose" }} />,
    );
    expect(html).toContain("retirez-la d&#x27;abord");
    expect(html).toMatch(/disabled=""[^>]*>Proposer/);
  });

  it("n°1 : accepté : seule la fin demandée par l'apporteur est offerte, jamais celle de la Société", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel
        apporteurId={ID}
        vue={{
          ...base,
          ligne: ligne("accepte", { accepteAt: new Date("2026-12-02T10:00:00Z") }),
          notification: { etat: "notifiee", notifieAt: new Date("2026-12-02T10:05:00Z") },
        }}
      />,
    );
    expect(html).toContain("fin demandée par l&#x27;apporteur");
    expect(html).toMatch(/name="initiative" value="apporteur"/);
    expect(html).not.toContain('value="societe"');
    expect(html).not.toMatch(/Société met fin|trente jours/);
  });

  it("accepté, e-mail en échec : alerte lisible et « Renvoyer la confirmation »", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel
        apporteurId={ID}
        vue={{
          ...base,
          ligne: ligne("accepte", { accepteAt: new Date("2026-12-02T10:00:00Z") }),
          notification: { etat: "echec" },
        }}
      />,
    );
    expect(html).toContain("pas encore en vigueur");
    expect(html).toContain('role="alert"');
    expect(html).toContain("n&#x27;a PAS pris effet");
    expect(html).toContain("Renvoyer la confirmation");
    expect(html).toContain("Enregistrer la fin demandée");
  });

  it("accepté et notifié : en vigueur, pas d'alerte ni de renvoi", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel
        apporteurId={ID}
        vue={{
          ...base,
          ligne: ligne("accepte", { accepteAt: new Date("2026-12-02T10:00:00Z") }),
          notification: { etat: "notifiee", notifieAt: new Date("2026-12-02T10:01:00Z") },
        }}
      />,
    );
    expect(html).toContain("en vigueur depuis");
    expect(html).not.toContain("Renvoyer la confirmation");
    expect(html).not.toContain("n&#x27;a PAS pris effet");
  });
});

describe("BlocAvenantAppel : interrupteur éteint, avenant accepté", () => {
  it("ni « Proposer » ni « Retirer » ; la fin demandée reste offerte, et le renvoi si l'e-mail n'est pas parti", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel
        apporteurId={ID}
        vue={{
          ...base,
          actif: false,
          ligne: ligne("accepte", { accepteAt: new Date("2026-12-02T10:00:00Z") }),
          notification: { etat: "echec" },
        }}
      />,
    );
    expect(html).toContain("data-avenant-appel-eteint");
    expect(html).not.toContain("Proposer l&#x27;option d&#x27;appel");
    expect(html).toContain("Enregistrer la fin demandée");
    expect(html).toContain("Renvoyer la confirmation");
  });
});

describe("BlocAvenantPage : interrupteur éteint = rendu inchangé", () => {
  it("sans `appel`, aucun bloc d'appel n'apparaît", () => {
    const vue = { fonctionAllumee: true, eligible: true, ligne: null };
    const html = renderToStaticMarkup(<BlocAvenantPage apporteurId={ID} vue={vue} />);
    expect(html).not.toContain("data-bloc-avenant-appel");
    expect(html).not.toContain("option d&#x27;appel");
  });

  it("avec `appel` actif, le « Proposer » de demandes-page-v1 est grisé", () => {
    const vue = {
      fonctionAllumee: true,
      eligible: true,
      ligne: null,
      appel: { ...base, ligne: ligne("propose") },
    };
    const html = renderToStaticMarkup(<BlocAvenantPage apporteurId={ID} vue={vue} />);
    expect(html).toContain("data-bloc-avenant-appel");
    expect(html).toMatch(/disabled=""[^>]*>Proposer<\/button>/);
  });
});

describe("BlocAvenantAppel — retour des gestes", () => {
  it("garde une zone d'annonce pour lecteurs d'écran à côté des boutons", () => {
    const html = renderToStaticMarkup(
      <BlocAvenantAppel apporteurId={ID} vue={{ ...base, ligne: null } as never} />,
    );
    expect(html).toContain("data-retour-avenant-appel");
    expect(html).toContain('role="status"');
    expect(html).toContain('role="alert"'); // deux zones fixes, jamais un rôle qui change
  });
});
