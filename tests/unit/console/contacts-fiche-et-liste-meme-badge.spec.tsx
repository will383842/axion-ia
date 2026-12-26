// Console Contacts, étape 2 : ce que montrent la liste, le filtre et la fiche d'un message.

import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { push, lister, maj, gestes, session } = vi.hoisted(() => ({
  push: vi.fn(),
  lister: vi.fn(),
  maj: vi.fn(),
  gestes: {
    marquerTraiteAction: vi.fn(async (_id: string) => ({ ok: true })),
    archiveSubmissionAction: vi.fn(async (_id: string) => ({ ok: true })),
    unarchiveSubmissionAction: vi.fn(async (_id: string) => ({ ok: true })),
    classerSansSuiteAction: vi.fn(async (_id: string) => ({ ok: true })),
    remettreATraiterAction: vi.fn(async (_id: string) => ({ ok: true })),
  },
  session: { role: "admin" },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/fr/p/contacts/messages",
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: session.role } }) }));
vi.mock("@/features/admin-submissions/actions", () => ({
  listSubmissionsAction: (a: unknown) => lister(a),
  updateSubmissionAction: (_p: unknown, fd: FormData) => maj(Object.fromEntries(fd)),
}));
vi.mock("@/features/admin-submissions/reply-actions", () => gestes);
vi.mock("@/features/admin-submissions/accuse-reception", () => ({
  lireAccusesMessages: async () => new Map(),
}));
vi.mock("@/features/commercial-application/invitation-apporteur", () => ({
  lireSuiviInvitationListe: async () => new Map(),
}));
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionRowActions", () => ({
  SubmissionRowActions: () => null,
}));

import { SubmissionUpdateForm } from "@/app/[locale]/(admin)/[adminPrefix]/submissions/[id]/SubmissionUpdateForm";
import {
  GestesClassement,
  gestesProposes,
} from "@/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/GestesClassement";
import { SubmissionsV2 } from "@/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionsV2";
import {
  VALEURS_ANCIENS_LIENS,
  VALEURS_FILTRE_STATUT,
} from "@/features/admin-submissions/filtre-statut";
import { ROLES_ADMIN } from "@/server/auth/habilitations";

const ligne = (id: string, plus: Record<string, unknown> = {}) => ({
  id,
  type: "contact",
  status: "new",
  locale: "fr",
  companyName: "",
  contactName: `Personne ${id}`,
  contactEmail: `${id}@exemple.invalid`,
  contactPhone: null,
  messageExtrait: null,
  submittedAt: new Date("2026-12-01T10:00:00Z"),
  replyCount: 0,
  needsAttention: false,
  archivedAt: null,
  deletedAt: null,
  lastReplyStatus: null,
  unifiedType: "audit",
  subType: null,
  origine: null,
  sansSuiteAt: null,
  pretASignerLe: null,
  lignesDeLaPersonne: 1,
  etape: null,
  ...plus,
});

async function afficherListe(
  searchParams: Record<string, string>,
  items: ReturnType<typeof ligne>[] = [],
  filtresImposes?: ReadonlyArray<string>,
) {
  lister.mockResolvedValue({ items, total: 60, page: 1, pageSize: 25, totalPages: 3 });
  render(
    await SubmissionsV2({
      adminPrefix: "p",
      searchParams,
      basePath: "contacts/messages",
      ...(filtresImposes ? { filtresImposes } : {}),
    }),
  );
}
const filtre = () => screen.getByLabelText("Statut") as HTMLSelectElement;

beforeEach(() => {
  vi.clearAllMocks();
  session.role = "admin";
  maj.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("liste : un seul badge", () => {
  it("chaque message porte son statut, sous la colonne « Statut »", async () => {
    await afficherListe({}, [ligne("m1"), ligne("m2", { status: "processed" })]);
    const cellules = (id: string) =>
      within(screen.getByText(`${id}@exemple.invalid`).closest("tr")!);
    expect(cellules("m1").getByText("À traiter")).toBeTruthy();
    expect(cellules("m2").getByText("Traité")).toBeTruthy();
    expect(screen.queryByText("Sans réponse")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Statut" })).toBeTruthy();
  });

  it("une ligne apporteur garde son état de réponse d'avant", async () => {
    await afficherListe({}, [
      ligne("a1", { unifiedType: "recrutement", subType: "candidature-commerciale" }),
    ]);
    expect(screen.getByText("Sans réponse")).toBeTruthy();
  });
});

describe("liste : un seul filtre « Statut »", () => {
  it("propose les valeurs que le serveur sait lire, sans « Nouveau » ni « En cours »", async () => {
    await afficherListe({});
    expect([...filtre().options].map((o) => o.value)).toEqual(
      VALEURS_FILTRE_STATUT.filter((v) => !VALEURS_ANCIENS_LIENS.includes(v)),
    );
    expect(screen.queryByText("Nouveau")).toBeNull();
    expect(screen.queryByText("En cours")).toBeNull();
    expect(screen.queryByLabelText("Statut réponse")).toBeNull();
  });

  it.each([
    ["new", "Nouveau (ancien lien)"],
    ["in_progress", "En cours (ancien lien)"],
  ])("ancien lien `?status=%s` : toujours filtré, et le menu le dit", async (status, libelle) => {
    await afficherListe({ status });
    expect(lister).toHaveBeenCalledWith(
      expect.objectContaining({ status, replyStatus: undefined }),
    );
    expect(filtre().value).toBe(status);
    expect(filtre().selectedOptions[0]?.textContent).toBe(libelle);
    expect(filtre().selectedOptions[0]?.hidden).toBe(true);
  });

  it("un ancien lien `?replyStatus=failed` se retrouve dans le filtre, la requête et l'export", async () => {
    await afficherListe({ replyStatus: "failed" });
    expect(filtre().value).toBe("failed");
    expect(lister).toHaveBeenCalledWith(
      expect.objectContaining({ replyStatus: "failed", status: undefined }),
    );
    const csv = screen.getByRole("link", { name: "Exporter CSV" }).getAttribute("href")!;
    expect(csv).toContain("replyStatus=failed");
    expect(csv).not.toContain("&status=");

    // Changer de valeur REMPLACE l'ancienne : jamais les deux dans l'adresse.
    fireEvent.change(filtre(), { target: { value: "processed" } });
    fireEvent.click(screen.getByRole("button", { name: "Appliquer" }));
    expect(push).toHaveBeenCalledWith("/fr/p/contacts/messages?status=processed");
  });

  it("valeur inconnue : « Tous », et rien d'inconnu n'atteint la requête", async () => {
    await afficherListe({ status: "nimporte", replyStatus: "quoi" });
    expect(filtre().value).toBe("all");
    expect(lister).toHaveBeenCalledWith(
      expect.objectContaining({ replyStatus: undefined, status: undefined }),
    );
  });

  it("vue « À traiter » : le filtre imposé n'est pas proposé, l'adresse ne l'élargit pas", async () => {
    await afficherListe({ status: "processed", replyStatus: "unanswered" }, [], ["replyStatus"]);
    expect(screen.queryByLabelText("Statut")).toBeNull();
    expect(lister).toHaveBeenCalledWith(
      expect.objectContaining({ replyStatus: "unanswered", status: undefined }),
    );
  });
});

describe("fiche : plus de menu « Statut »", () => {
  it("les notes et la personne en charge s'enregistrent, sans statut", async () => {
    render(<SubmissionUpdateForm id="m1" currentInternalNotes="ancien" currentAssignedTo={null} />);
    expect(screen.queryByRole("combobox")).toBeNull();
    fireEvent.change(screen.getByLabelText(/Notes internes/), { target: { value: "Rappeler" } });
    fireEvent.change(screen.getByLabelText(/Assigné à/), { target: { value: "Will" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() =>
      expect(maj).toHaveBeenCalledWith({ id: "m1", internalNotes: "Rappeler", assignedTo: "Will" }),
    );
    expect(await screen.findByText("Mise à jour enregistrée.")).toBeTruthy();
  });
});

describe("fiche : classer reste possible", () => {
  it.each([
    [{ status: "new", archive: false, sansSuite: false }, ["traite", "archiver", "sans-suite"]],
    [
      { status: "processed", archive: false, sansSuite: false },
      ["archiver", "sans-suite", "remettre"],
    ],
    [{ status: "archived", archive: true, sansSuite: false }, ["desarchiver", "sans-suite"]],
    [{ status: "archived", archive: true, sansSuite: true }, ["desarchiver", "remettre"]],
  ])("%j : %j", (etat, attendus) => {
    expect(gestesProposes(etat)).toEqual(attendus);
  });

  /** L'action serveur posée sur le formulaire, appelée comme Next l'appelle. */
  const envoyer = (geste: string) => {
    const el = GestesClassement({
      id: "m1",
      role: "admin",
      status: "new",
      archive: false,
      sansSuite: false,
    });
    const fd = new FormData();
    fd.set("geste", geste);
    return (el as ReactElement<{ action: (fd: FormData) => Promise<void> }>).props.action(fd);
  };

  it.each([
    ["traite", "marquerTraiteAction"],
    ["archiver", "archiveSubmissionAction"],
    ["desarchiver", "unarchiveSubmissionAction"],
    ["sans-suite", "classerSansSuiteAction"],
    ["remettre", "remettreATraiterAction"],
  ] as const)("%s passe par l'action existante %s", async (geste, action) => {
    await envoyer(geste);
    for (const [nom, fn] of Object.entries(gestes)) {
      expect(fn.mock.calls, nom).toEqual(nom === action ? [["m1"]] : []);
    }
  });

  it.each(ROLES_ADMIN)("rôle %s : des boutons seulement si le serveur les accepte", (role) => {
    render(<GestesClassement id="m1" role={role} status="new" archive={false} sansSuite={false} />);
    const accepte = ["super_admin", "admin", "editor"].includes(role);
    expect(screen.queryAllByRole("button")).toHaveLength(accepte ? 3 : 0);
    expect(screen.queryByText("Permission insuffisante.") !== null).toBe(!accepte);
  });

  it("secrétaire : le formulaire refuse aussi, même envoyé à la main", async () => {
    session.role = "secretaire";
    await expect(envoyer("traite")).rejects.toThrow("forbidden");
    expect(gestes.marquerTraiteAction).not.toHaveBeenCalled();
  });

  it("geste inconnu, rôle de lecture ou échec : refusé, jamais muet", async () => {
    await expect(envoyer("constructor")).rejects.toThrow("geste_inconnu");
    session.role = "reader";
    await expect(envoyer("traite")).rejects.toThrow("forbidden");
    expect(gestes.marquerTraiteAction).not.toHaveBeenCalled();
    session.role = "admin";
    gestes.marquerTraiteAction.mockResolvedValueOnce({ ok: false });
    await expect(envoyer("traite")).rejects.toThrow("classement_impossible");
  });
});
