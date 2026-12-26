// Rubrique Contacts plus simple (étape 1) : un seul nom par écran (le titre de la page est le
// libellé du menu), le lien « Fiche de la personne », et les filtres repliés des messages.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/fr/p/contacts/messages",
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/features/admin-submissions/actions", () => ({
  listSubmissionsAction: () =>
    Promise.resolve({ items: [], total: 0, page: 1, pageSize: 25, totalPages: 1 }),
}));
vi.mock("@/features/admin-submissions/accuse-reception", () => ({
  lireAccusesMessages: () => Promise.resolve(new Map()),
}));
vi.mock("@/features/commercial-application/invitation-apporteur", () => ({
  lireSuiviInvitationListe: () => Promise.resolve(new Map()),
}));
vi.mock("../../submissions/_v2/SubmissionRowActions", () => ({ SubmissionRowActions: () => null }));

import { buildAdminNav } from "@/lib/admin-nav";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { SubmissionsV2 } from "../../submissions/_v2/SubmissionsV2";
import { LienFichePersonne } from "../_composants/LienFichePersonne";

afterEach(cleanup);

const DOSSIER = "src/app/[locale]/(admin)/[adminPrefix]/contacts";
const source = (chemin: string) => readFileSync(resolve(process.cwd(), DOSSIER, chemin), "utf8");

/** L'écran qui porte le titre, quand ce n'est pas le `page.tsx` de la route. */
const ECRAN: Readonly<Record<string, string>> = {
  "/commercial": "commercial/_liste/ListeCandidatsApporteurs.tsx",
  "/candidatures": "candidatures/_v2/ApplicationsV2.tsx",
};

const ENTREES = buildAdminNav("p")
  .filter((e) => /^\/fr\/p\/contacts(\/|$)/.test(e.href))
  .map((e) => [e.href.replace("/fr/p/contacts", ""), e.label] as const);

describe("un seul nom par écran : le titre de la page est le libellé du menu", () => {
  it("le menu contient bien les écrans de la rubrique (sinon rien n'est vérifié)", () => {
    expect(ENTREES.length).toBeGreaterThanOrEqual(14);
  });

  it.each(ENTREES)("contacts%s → « %s »", (route, libelle) => {
    const texte = source(ECRAN[route] ?? `${route.slice(1)}/page.tsx`.replace(/^\//, ""));
    if (route === "/candidatures") {
      // Deux entrées de menu mènent à cet écran : la liste, et sa vue « Formateurs freelance ».
      expect(texte).toContain(`vueFormateursFreelance ? "Candidatures" : "${libelle}"`);
      expect(texte).toContain(": titreMenu}");
    } else {
      expect(texte).toContain(`title="${libelle}"`);
    }
  });
});

describe("lien « Fiche de la personne »", () => {
  it("mène à l'empreinte de l'adresse, celle des autres fiches", () => {
    render(<LienFichePersonne adminPrefix="p" email=" Jean@Exemple.invalid " />);
    expect(screen.getByRole("link", { name: "Fiche de la personne" }).getAttribute("href")).toBe(
      `/fr/p/contacts/personne/${hashEmailForLookup("jean@exemple.invalid")}`,
    );
  });

  it.each([null, undefined, "", "  "])("sans e-mail (%j) : aucun lien", (email) => {
    const { container } = render(<LienFichePersonne adminPrefix="p" email={email} />);
    expect(container.innerHTML).toBe("");
  });

  it("est posé sur la fiche d'un appel et sur celle d'une candidature", () => {
    expect(source("appels/[id]/page.tsx")).toContain(
      "<LienFichePersonne adminPrefix={adminPrefix} email={event.inviteeEmail} />",
    );
    expect(source("candidatures/[id]/page.tsx")).toContain(
      "<LienFichePersonne adminPrefix={adminPrefix} email={a.email} />",
    );
  });
});

describe("liste des messages : filtres repliés", () => {
  const afficher = async (
    searchParams: Record<string, string>,
    forcedTypes?: ReadonlyArray<string>,
    filtresImposes?: ReadonlyArray<string>,
  ) => {
    render(
      await SubmissionsV2({
        adminPrefix: "p",
        searchParams,
        basePath: "contacts/messages",
        ...(forcedTypes ? { forcedTypes } : {}),
        ...(filtresImposes ? { filtresImposes } : {}),
      }),
    );
    const repli = screen.getByText("Plus de filtres").closest("details");
    if (!repli) throw new Error("repli introuvable");
    return repli;
  };

  it("sans filtre : fermé ; recherche et statut restent dehors, les autres dedans", async () => {
    const repli = await afficher({ search: "martin", status: "new" });
    expect(repli.open).toBe(false);
    expect(repli.contains(screen.getByLabelText(/^Recherche/))).toBe(false);
    expect(repli.contains(screen.getByLabelText("Statut"))).toBe(false);
    for (const nom of ["Catégorie", "Langue", "Date début", "Date fin"]) {
      expect(repli.contains(screen.getByLabelText(nom)), nom).toBe(true);
    }
  });

  it.each([
    ["unifiedType", "presse"],
    ["locale", "en"],
    ["dateFrom", "2026-12-01"],
    ["dateTo", "2026-12-31"],
  ])("filtre replié actif (%s) : ouvert d'office", async (cle, valeur) => {
    expect((await afficher({ [cle]: valeur })).open).toBe(true);
  });

  it("« all » n'est pas un filtre actif, ni la catégorie quand la route l'impose", async () => {
    expect((await afficher({ locale: "all" })).open).toBe(false);
    cleanup();
    expect((await afficher({ unifiedType: "presse" }, ["presse"])).open).toBe(false);
  });

  it("le statut de réponse vit dans « Statut », hors du repli : il ne l'ouvre pas", async () => {
    const repli = await afficher({ replyStatus: "unanswered" });
    expect(repli.open).toBe(false);
    expect((screen.getByLabelText("Statut") as HTMLSelectElement).value).toBe("unanswered");
  });

  it("« À traiter » : le filtre posé par la route n'ouvre pas le repli, un filtre choisi oui", async () => {
    const impose = ["replyStatus"];
    expect((await afficher({ replyStatus: "unanswered" }, undefined, impose)).open).toBe(false);
    cleanup();
    expect(
      (await afficher({ replyStatus: "unanswered", locale: "en" }, undefined, impose)).open,
    ).toBe(true);
  });
});
