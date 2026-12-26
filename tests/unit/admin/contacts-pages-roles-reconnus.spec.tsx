/**
 * Deux pages de la rubrique Contacts ne vérifiaient que la présence d'une session.
 * Elles passent par `gardePage("consultation")`, la vraie, avant toute lecture en base :
 * un rôle non reconnu ne déclenche aucune lecture, les rôles d'`AdminRole` gardent l'accès.
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  session: null as unknown,
  lireFiche: vi.fn(),
  lireMessages: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/fr/console/contacts/messages",
}));
vi.mock("@/features/personne/fiche-personne", () => ({ lireFichePersonne: d.lireFiche }));
vi.mock("@/features/admin-emails/emails-de-la-personne", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/admin-emails/emails-de-la-personne")>()),
  lireEmailsAdressesA: () => Promise.resolve({ emails: [], tronque: false }),
}));
// La page rend `<SubmissionsV2>`, composant serveur asynchrone : le double note qu'il est
// atteint. Tant qu'il ne l'est pas, la liste des messages n'est jamais lue.
vi.mock("@/app/[locale]/(admin)/[adminPrefix]/submissions/_v2/SubmissionsV2", () => ({
  SubmissionsV2: (props: { title?: string }) => {
    d.lireMessages();
    return <h1>{props.title}</h1>;
  },
}));

import PageMessages from "@/app/[locale]/(admin)/[adminPrefix]/contacts/messages/page";
import PagePersonne from "@/app/[locale]/(admin)/[adminPrefix]/contacts/personne/[empreinte]/page";
import { ROLES_CONSULTATION } from "@/server/auth/habilitations";

const PAGES = [
  {
    nom: "contacts/personne/[empreinte]",
    lecture: d.lireFiche,
    attendu: "Camille Durand",
    rendre: () =>
      PagePersonne({
        params: Promise.resolve({ adminPrefix: "console", empreinte: "a".repeat(64) }),
      }),
  },
  {
    nom: "contacts/messages",
    lecture: d.lireMessages,
    attendu: "Tous les messages",
    rendre: () =>
      PageMessages({
        params: Promise.resolve({ adminPrefix: "console" }),
        searchParams: Promise.resolve({}),
      }),
  },
] as const;

beforeEach(() => {
  d.session = null;
  d.lireMessages.mockReset();
  d.lireFiche.mockReset().mockResolvedValue({
    empreinte: "a".repeat(64),
    nom: "Camille Durand",
    traces: [],
    compte: { apporteur: 0, emploi: 0, autre: 0 },
    desDeuxCotes: false,
    adresses: ["camille@exemple.test"],
    submissionIds: [],
    telephone: null,
    ficheClientId: null,
    adresseDemande: null,
  });
});

describe.each(PAGES)("$nom", ({ lecture, attendu, rendre }) => {
  it("sans session : renvoi vers la connexion, aucune lecture", async () => {
    await expect(rendre()).rejects.toThrow("NEXT_REDIRECT /fr/console/login");
    expect(lecture).not.toHaveBeenCalled();
  });

  it.each(["role_inconnu", null, undefined])(
    "rôle non reconnu (%s) : aucune lecture, rien n'est rendu",
    async (role) => {
      d.session = { user: { id: "u1", role } };
      expect(renderToStaticMarkup(await rendre())).toBe("");
      expect(lecture).not.toHaveBeenCalled();
    },
  );

  it("les six rôles de la console sont bien ceux qu'on vérifie", () => {
    expect(ROLES_CONSULTATION).toHaveLength(6);
    expect(ROLES_CONSULTATION).toContain("reader");
  });

  it.each([...ROLES_CONSULTATION])("rôle %s : rendu normal", async (role) => {
    d.session = { user: { id: "u1", role } };
    expect(renderToStaticMarkup(await rendre())).toContain(attendu);
    expect(lecture).toHaveBeenCalledTimes(1);
  });
});
