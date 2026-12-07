// La liste « Candidats apporteurs » par étape : onglets avec compteurs (rendus
// serveur), `?etape=` gardé en changeant de page, bouton « Envoyer le contrat »
// seulement pour l'administrateur et seulement pour un retenu sans contrat.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const parEtape = vi.fn();
vi.mock("@/features/admin-submissions/actions", () => ({
  listApporteursParEtapeAction: (...a: unknown[]) => parEtape(...a),
  listSubmissionsAction: vi.fn(),
}));
vi.mock("@/features/admin-submissions/accuse-reception", () => ({
  lireAccusesMessages: () => Promise.resolve(new Map()),
}));
vi.mock("@/features/commercial-application/invitation-apporteur", () => ({
  lireSuiviInvitationListe: () => Promise.resolve(new Map()),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/components/admin/contacts/CreerFicheEtContrat", () => ({
  CreerFicheEtContrat: ({
    calendlyEventId,
    peutEnvoyer,
  }: {
    calendlyEventId: string;
    peutEnvoyer: boolean;
  }) =>
    peutEnvoyer ? (
      <button type="button">Créer la fiche et préparer le contrat ({calendlyEventId})</button>
    ) : null,
}));
vi.mock("../../SubmissionFilters", () => ({ SubmissionFilters: () => null }));
vi.mock("../SubmissionRowActions", () => ({ SubmissionRowActions: () => null }));
vi.mock("@/components/admin/accuse/AccuseReceptionAuto", () => ({ MentionAccuse: () => null }));
vi.mock("@/components/admin/contacts/BoutonContratLigne", () => ({
  BoutonContratLigne: ({ calendlyEventId }: { calendlyEventId: string }) => (
    <button type="button">Envoyer le contrat ({calendlyEventId})</button>
  ),
}));
// Le tableau lui-même a ses tests : ici, seules comptent les cellules et les paramètres de pagination.
vi.mock("../../../_v2/AdminListScaffold", () => ({
  AdminListScaffold: (p: {
    rows: Array<{ id: string; cells: React.ReactNode[] }>;
    paginationPreservedParams: Record<string, string | undefined>;
  }) => (
    <div>
      <pre data-testid="pagination">{JSON.stringify(p.paginationPreservedParams)}</pre>
      {p.rows.map((r) => (
        <div key={r.id} data-testid={`ligne-${r.id}`}>
          {r.cells[0]}
        </div>
      ))}
    </div>
  ),
}));

import { SubmissionsV2 } from "../SubmissionsV2";
import { GROUPES_ETAPE } from "@/lib/commercial-application/etape-suivi-apporteur";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";

function ligne(id: string) {
  return {
    id,
    type: "contact",
    status: "new",
    locale: "fr",
    companyName: "",
    contactName: "Jeanne Martin",
    contactEmail: "j@x.fr",
    contactPhone: null,
    messageExtrait: null,
    sector: null,
    assignedTo: null,
    submittedAt: new Date("2026-11-01T10:00:00Z"),
    replyCount: 0,
    needsAttention: false,
    archivedAt: null,
    deletedAt: null,
    lastRepliedAt: null,
    lastReplyStatus: null,
    unifiedType: "recrutement",
    subType: CANDIDATURE_COMMERCIALE_SUBTYPE,
    origine: null,
    sansSuiteAt: null,
    pretASignerLe: null,
    lignesDeLaPersonne: 1,
    etape: null,
  };
}

const retenuSansContrat: SuiviInvitation = {
  invitation: new Date("2026-10-01T10:00:00Z"),
  relances: [],
  echange: "reserve",
  echangeLe: new Date("2026-10-02T10:00:00Z"),
  decision: { type: "retenu", le: new Date("2026-11-20T10:00:00Z") },
  echangeRetenuId: "evt_42",
};

function resultat(compteurs: Partial<Record<string, number>> = {}) {
  const c = Object.fromEntries(GROUPES_ETAPE.map((g) => [g.groupe, compteurs[g.groupe] ?? 0]));
  return {
    items: [ligne("p1")],
    total: 40,
    page: 1,
    pageSize: 25,
    totalPages: 2,
    transmissionPartnersOuverte: false,
    compteurs: c,
    compteursIncomplets: false,
    invitations: new Map([["p1", retenuSansContrat]]),
    dossiers: new Map(),
    motifs: new Map(),
    retenusSansFiche: [] as Array<Record<string, unknown>>,
  };
}

async function rendre(over: { peutEnvoyerContrat?: boolean; sp?: Record<string, string> } = {}) {
  render(
    await SubmissionsV2({
      adminPrefix: "admin",
      searchParams: over.sp ?? {},
      basePath: "contacts/commercial",
      forcedTypes: ["recrutement"],
      perimetre: "apporteurs",
      title: "Candidats apporteurs",
      peutEnvoyerContrat: over.peutEnvoyerContrat ?? false,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  parEtape.mockResolvedValue(resultat({ "a-envoyer": 3, "avant-echange": 5 }));
});
afterEach(() => cleanup());

describe("les onglets « Étape »", () => {
  it("un onglet par groupe, avec son compteur, « À envoyer » en premier après « Toutes les étapes »", async () => {
    await rendre();
    const nav = screen.getByText("Étape", { selector: "p" }).parentElement!;
    const libelles = Array.from(nav.querySelectorAll("a")).map((a) => a.textContent);
    expect(libelles[0]).toMatch(/^Toutes les étapes8$/);
    expect(libelles[1]).toMatch(/^À envoyer : contrat3$/);
    expect(libelles).toHaveLength(1 + GROUPES_ETAPE.length);
  });

  it("l'onglet choisi est transmis à la lecture et reste actif", async () => {
    await rendre({ sp: { etape: "a-envoyer" } });
    expect(parEtape).toHaveBeenCalledWith(expect.anything(), "a-envoyer");
    // Seulement dans le bloc « Étape » (la rangée « Vue » a aussi son onglet actif).
    const nav = screen.getByText("Étape", { selector: "p" }).parentElement!;
    const actifs = nav.querySelectorAll('[aria-current="page"]');
    expect(actifs).toHaveLength(1);
    expect(actifs[0]!.textContent).toMatch(/^À envoyer : contrat/);
  });

  it("changer de Vue garde l'onglet « Étape » choisi", async () => {
    await rendre({ sp: { etape: "a-envoyer" } });
    const vue = screen.getByText("Vue", { selector: "p" }).parentElement!;
    const hrefs = Array.from(vue.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h).toContain("etape=a-envoyer");
  });

  it("une valeur inconnue de ?etape= donne tous les candidats", async () => {
    await rendre({ sp: { etape: "nimporte" } });
    expect(parEtape).toHaveBeenCalledWith(expect.anything(), null);
  });

  it("?etape= est gardé dans la pagination", async () => {
    await rendre({ sp: { etape: "signes" } });
    expect(JSON.parse(screen.getByTestId("pagination").textContent!)["etape"]).toBe("signes");
  });

  it("lecture accessoire en échec : « Compteurs incomplets » affiché", async () => {
    parEtape.mockResolvedValue({ ...resultat(), compteursIncomplets: true });
    await rendre();
    expect(screen.getByText(/Compteurs incomplets/)).toBeTruthy();
  });
});

describe("« Envoyer le contrat » sur la ligne", () => {
  it("administrateur + retenu sans contrat : le bouton, avec l'échange retenu", async () => {
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.getByRole("button", { name: /Envoyer le contrat \(evt_42\)/ })).toBeTruthy();
    expect(screen.getByText(/depuis \d+ j/)).toBeTruthy();
  });

  it("sans le droit : pas de bouton, on dit qui doit l'envoyer", async () => {
    await rendre({ peutEnvoyerContrat: false });
    expect(screen.queryByRole("button", { name: /Envoyer le contrat/ })).toBeNull();
    expect(screen.getByText(/Un administrateur doit l.envoyer/)).toBeTruthy();
  });

  it("administrateur, retenu sans contrat, sans échange retenu : lien « Envoyer depuis la fiche »", async () => {
    parEtape.mockResolvedValue({
      ...resultat(),
      invitations: new Map([
        [
          "p1",
          {
            invitation: new Date("2026-10-01T10:00:00Z"),
            relances: [],
            echange: "reserve",
            echangeLe: new Date("2026-10-02T10:00:00Z"),
            decision: { type: "retenu", le: new Date("2026-11-20T10:00:00Z") },
          },
        ],
      ]),
    });
    await rendre({ peutEnvoyerContrat: true });
    const lien = screen.getByRole("link", { name: "Envoyer depuis la fiche" });
    expect(lien.getAttribute("href")).toContain("/contacts/commercial/p1");
  });

  it("pas de bouton si l'étape n'est pas « retenu sans contrat »", async () => {
    parEtape.mockResolvedValue({
      ...resultat(),
      invitations: new Map([
        ["p1", { invitation: new Date("2026-10-01T10:00:00Z"), relances: [], echange: null }],
      ]),
    });
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.queryByRole("button", { name: /Envoyer le contrat/ })).toBeNull();
  });
});

describe("« Retenus sans fiche » (onglet À envoyer)", () => {
  const retenu = {
    eventId: "evt_77",
    nomAffiche: "ANDELE",
    debut: new Date("2026-12-01T10:00:00Z"),
    retenuLe: new Date("2026-12-02T10:00:00Z"),
    source: "api_poll",
  };

  it("sur l'onglet « À envoyer » : le bloc, le lien vers le rendez-vous et le bouton de création", async () => {
    parEtape.mockResolvedValue({ ...resultat({ "a-envoyer": 1 }), retenusSansFiche: [retenu] });
    await rendre({ sp: { etape: "a-envoyer" }, peutEnvoyerContrat: true });
    expect(screen.getByRole("heading", { name: /Retenus sans fiche \(1\)/ })).toBeTruthy();
    expect(screen.getByText("ANDELE")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Voir le rendez-vous/ }).getAttribute("href")).toBe(
      "/fr/admin/contacts/appels/evt_77",
    );
    expect(
      screen.getByRole("button", { name: /Créer la fiche et préparer le contrat \(evt_77\)/ }),
    ).toBeTruthy();
  });

  it("sans le droit d'engager : le bloc se lit, mais aucun bouton", async () => {
    parEtape.mockResolvedValue({ ...resultat({ "a-envoyer": 1 }), retenusSansFiche: [retenu] });
    await rendre({ sp: { etape: "a-envoyer" }, peutEnvoyerContrat: false });
    expect(screen.getByTestId("retenus-sans-fiche")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Créer la fiche/ })).toBeNull();
  });

  it("hors de l'onglet « À envoyer » : aucun bloc", async () => {
    parEtape.mockResolvedValue({ ...resultat(), retenusSansFiche: [retenu] });
    await rendre({ sp: { etape: "signes" } });
    expect(screen.queryByTestId("retenus-sans-fiche")).toBeNull();
  });

  it("aucun retenu sans fiche : aucun bloc", async () => {
    await rendre({ sp: { etape: "a-envoyer" } });
    expect(screen.queryByTestId("retenus-sans-fiche")).toBeNull();
  });
});
