// La liste « Candidats apporteurs » (maquette du 2026-12-07) : un seul rang
// d'onglets avec compteurs (« À faire » par défaut), Archivés et Corbeille à
// droite, `?onglet=` gardé en changeant de page, bouton « Envoyer le contrat »
// seulement pour l'administrateur et seulement pour un retenu sans contrat.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";

const lecture = vi.fn();
vi.mock("@/features/admin-submissions/actions", () => ({
  listCandidatsParOngletAction: (...a: unknown[]) => lecture(...a),
}));
vi.mock("@/components/admin/contacts/AnnonceContratListe", () => ({
  AnnonceContratListe: () => null,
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
vi.mock(
  "@/app/[locale]/(admin)/[adminPrefix]/contacts/commercial/_liste/MenuLigneCandidat",
  () => ({ MenuLigneCandidat: () => <span data-testid="menu" /> }),
);
vi.mock(
  "@/app/[locale]/(admin)/[adminPrefix]/contacts/commercial/_liste/SelectionCandidats",
  () => ({ SelectionCandidats: ({ children }: { children: React.ReactNode }) => <>{children}</> }),
);
vi.mock("@/components/admin/contacts/BoutonContratLigne", () => ({
  BoutonContratLigne: ({ calendlyEventId }: { calendlyEventId: string }) => (
    <button type="button">Envoyer le contrat ({calendlyEventId})</button>
  ),
}));

import { ListeCandidatsApporteurs } from "../../../contacts/commercial/_liste/ListeCandidatsApporteurs";
import { ONGLETS_CANDIDATS } from "@/lib/commercial-application/onglets-candidats-apporteurs";
import { CANDIDATURE_COMMERCIALE_SUBTYPE } from "@/lib/commercial-application/model";
import type { EtapeSuivi } from "@/lib/commercial-application/etape-suivi-apporteur";
import type { SuiviInvitation } from "@/lib/commercial-application/relance-invitation";

function ligne(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    type: "contact",
    status: "new",
    locale: "fr",
    companyName: "",
    contactName: "Jeanne Martin",
    contactEmail: "j@x.fr",
    contactPhone: "0600000000",
    messageExtrait: "Bonjour, je souhaite en savoir plus.",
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
    contratDemandeLe: null,
    lignesDeLaPersonne: 1,
    etape: null,
    ...over,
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

function resultat(over: Record<string, unknown> = {}) {
  const compteurs = Object.fromEntries(ONGLETS_CANDIDATS.map((o) => [o.onglet, 0]));
  Object.assign(compteurs, { "a-faire": 8, nouveaux: 5, "contrat-a-envoyer": 3 });
  const etape: EtapeSuivi = { type: "retenu-sans-contrat" };
  return {
    items: [ligne("p1")],
    total: 40,
    page: 1,
    pageSize: 50,
    totalPages: 2,
    transmissionPartnersOuverte: false,
    compteurs,
    nombreArchives: 6,
    nombreCorbeille: 0,
    nombreTests: 7,
    nombreDoublons: 3,
    compteursIncomplets: false,
    invitations: new Map([["p1", retenuSansContrat]]),
    dossiers: new Map(),
    motifs: new Map(),
    retenusSansFiche: [] as Array<Record<string, unknown>>,
    appelDe: new Map(),
    interdits: new Map<string, string>(),
    etapeDe: new Map([["p1", etape]]),
    ongletDe: new Map([["p1", "contrat-a-envoyer"]]),
    ...over,
  };
}

async function rendre(over: { peutEnvoyerContrat?: boolean; sp?: Record<string, string> } = {}) {
  render(
    await ListeCandidatsApporteurs({
      adminPrefix: "admin",
      searchParams: over.sp ?? {},
      peutEnvoyerContrat: over.peutEnvoyerContrat ?? false,
      peutEffacer: false,
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  lecture.mockResolvedValue(resultat());
});
afterEach(() => cleanup());

describe("les onglets", () => {
  it("un SEUL rang d'étapes : douze onglets avec compteur, « À faire » en premier et par défaut", async () => {
    await rendre();
    const nav = screen.getByRole("navigation", { name: "Étapes" });
    const premier = nav.querySelector(".admin-filter-tabs")!;
    const libelles = Array.from(premier.querySelectorAll("a")).map((a) => a.textContent);
    expect(libelles).toHaveLength(ONGLETS_CANDIDATS.length);
    expect(libelles[0]).toMatch(/^À faire\s*8$/);
    expect(premier.querySelectorAll('[aria-current="page"]')[0]!.textContent).toMatch(
      /^À faire\s*8$/,
    );
    expect(screen.queryByText("Vue", { selector: "p" })).toBeNull();
  });

  it("un onglet à zéro est grisé", async () => {
    await rendre();
    const clos = screen.getByRole("link", { name: /^Clos\s*0$/ });
    expect(clos.className).toContain("color-admin-fg-muted");
    expect(clos.className).not.toContain("opacity");
    expect(screen.getByRole("link", { name: /^Nouveaux\s*5$/ }).className).not.toContain(
      "color-admin-fg-muted",
    );
  });

  it("Archivés et Corbeille sont à droite, avec leur compteur", async () => {
    await rendre();
    expect(screen.getByRole("link", { name: /^Archivés\s*6$/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: /^Corbeille\s*0$/ })).toBeTruthy();
  });

  it("l'onglet choisi est transmis à la lecture et reste actif", async () => {
    await rendre({ sp: { onglet: "nouveaux" } });
    expect(lecture).toHaveBeenCalledWith(
      expect.objectContaining({ pageSize: 50 }),
      expect.objectContaining({ onglet: "nouveaux", vue: "actifs" }),
    );
    expect(screen.getByRole("link", { name: /^Nouveaux\s*5$/ }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("une valeur inconnue de ?onglet= donne « À faire »", async () => {
    await rendre({ sp: { onglet: "nimporte" } });
    expect(lecture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ onglet: "a-faire" }),
    );
  });

  it("Corbeille : ?vue=corbeille (et l'ancien ?deleted=true) lisent la corbeille, aucun onglet d'étape actif", async () => {
    await rendre({ sp: { deleted: "true" } });
    expect(lecture).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ vue: "corbeille" }),
    );
    expect(screen.getByRole("link", { name: /^Corbeille\s*0$/ }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(
      screen.getByRole("link", { name: /^À faire\s*8$/ }).getAttribute("aria-current"),
    ).toBeNull();
  });

  it("?onglet= est gardé dans la pagination et dans les filtres", async () => {
    await rendre({ sp: { onglet: "signes", search: "martin" } });
    const suivant = screen.getByRole("link", { name: /Suivant/ });
    expect(suivant.getAttribute("href")).toContain("onglet=signes");
    expect(suivant.getAttribute("href")).toContain("search=martin");
    const recherche = screen.getByRole("search");
    expect((recherche.querySelector('input[name="onglet"]') as HTMLInputElement).value).toBe(
      "signes",
    );
  });

  it("lecture accessoire en échec : « Compteurs incomplets » affiché", async () => {
    lecture.mockResolvedValue(resultat({ compteursIncomplets: true }));
    await rendre();
    expect(screen.getByText(/Compteurs incomplets/)).toBeTruthy();
  });
});

describe("« Envoyer le contrat » sur la ligne", () => {
  it("administrateur + retenu sans contrat : le bouton, avec l'échange retenu", async () => {
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.getByRole("button", { name: /Envoyer le contrat \(evt_42\)/ })).toBeTruthy();
  });

  it("sans le droit : pas de bouton, on dit qui doit l'envoyer", async () => {
    await rendre({ peutEnvoyerContrat: false });
    expect(screen.queryByRole("button", { name: /Envoyer le contrat/ })).toBeNull();
    expect(screen.getByText(/Un administrateur doit l.envoyer/)).toBeTruthy();
  });

  it("pas de bouton si l'étape n'est pas « retenu sans contrat »", async () => {
    lecture.mockResolvedValue(
      resultat({
        etapeDe: new Map([["p1", { type: "candidat", motif: null }]]),
        ongletDe: new Map([["p1", "nouveaux"]]),
        invitations: new Map(),
      }),
    );
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.queryByRole("button", { name: /Envoyer le contrat/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Envoyer le lien" })).toBeTruthy();
  });
});

describe("« Contrat demandé » sur la ligne (bouton de l'e-mail « après l'échange »)", () => {
  const demande = (): Record<string, unknown> =>
    resultat({
      etapeDe: new Map([["p1", { type: "contrat-demande", le: new Date("2026-12-09T13:05:00Z") }]]),
      ongletDe: new Map([["p1", "contrat-a-envoyer"]]),
    });

  it("le mot de l'étape est dit, dans « Contrat à envoyer »", async () => {
    lecture.mockResolvedValue(demande());
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.getByText("Contrat demandé")).toBeTruthy();
  });

  it("administrateur avec un échange retenu : le geste habituel « Envoyer le contrat »", async () => {
    lecture.mockResolvedValue(demande());
    await rendre({ peutEnvoyerContrat: true });
    expect(screen.getByRole("button", { name: /Envoyer le contrat \(evt_42\)/ })).toBeTruthy();
  });

  it("sans le droit ou sans échange : un lien vers la fiche (la demande ne se perd pas)", async () => {
    lecture.mockResolvedValue(demande());
    await rendre({ peutEnvoyerContrat: false });
    expect(screen.queryByRole("button", { name: /Envoyer le contrat/ })).toBeNull();
    const l = screen.getByRole("link", { name: "Ouvrir la fiche" });
    expect(l.getAttribute("href")).toBe("/fr/admin/contacts/commercial/p1#rendez-vous");
  });
});

describe("la ligne", () => {
  it("le nom est le lien vers la fiche, l'e-mail et le téléphone dessous, la case est nommée", async () => {
    await rendre();
    const l = screen.getByRole("link", { name: "Jeanne Martin" });
    expect(l.getAttribute("href")).toBe("/fr/admin/contacts/commercial/p1");
    expect(screen.getByText("j@x.fr · 0600000000")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Sélectionner Jeanne Martin" })).toBeTruthy();
  });

  it("sans nom : la partie avant @ ; « 2 fiches » et « Test ? » en étiquettes", async () => {
    lecture.mockResolvedValue(
      resultat({
        items: [
          ligne("p1", { contactName: "", contactEmail: "test.julie@x.fr", lignesDeLaPersonne: 2 }),
        ],
      }),
    );
    await rendre();
    expect(screen.getByRole("link", { name: "test.julie" })).toBeTruthy();
    expect(screen.getByText("2 fiches")).toBeTruthy();
    expect(screen.getByText("Test ?")).toBeTruthy();
  });

  it("la date de candidature est en infobulle de la date utile ; le message se déplie dans un panneau fixe", async () => {
    await rendre();
    const t = screen.getByText(/Retenu il y a/);
    expect(t.getAttribute("title")).toMatch(/^Candidature du 01\/11\/2026/);
    const ligneP1 = screen.getByRole("link", { name: "Jeanne Martin" }).closest("tr")!;
    expect(within(ligneP1).getByRole("button", { name: /^Message de/ })).toBeTruthy();
    expect(within(ligneP1).getAllByTestId("menu")).toHaveLength(1);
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
    lecture.mockResolvedValue({ ...resultat({ "a-envoyer": 1 }), retenusSansFiche: [retenu] });
    await rendre({ sp: { onglet: "contrat-a-envoyer" }, peutEnvoyerContrat: true });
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
    lecture.mockResolvedValue({ ...resultat({ "a-envoyer": 1 }), retenusSansFiche: [retenu] });
    await rendre({ sp: { onglet: "contrat-a-envoyer" }, peutEnvoyerContrat: false });
    expect(screen.getByTestId("retenus-sans-fiche")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Créer la fiche/ })).toBeNull();
  });

  it("hors de l'onglet « À envoyer » : aucun bloc", async () => {
    lecture.mockResolvedValue({ ...resultat(), retenusSansFiche: [retenu] });
    await rendre({ sp: { onglet: "signes" } });
    expect(screen.queryByTestId("retenus-sans-fiche")).toBeNull();
  });

  it("aucun retenu sans fiche : aucun bloc", async () => {
    await rendre({ sp: { onglet: "contrat-a-envoyer" } });
    expect(screen.queryByTestId("retenus-sans-fiche")).toBeNull();
  });
});
