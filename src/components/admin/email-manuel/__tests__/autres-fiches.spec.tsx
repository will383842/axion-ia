// @vitest-environment jsdom
/**
 * E-mail écrit à la main, lot 8 : bouton et historique sur les fiches rendez-vous, apporteur,
 * formateur et stagiaire. Éteint ou sans le droit : rien, et aucune lecture. L'historique ne lit que
 * les e-mails de la fiche.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const b = vi.hoisted(() => ({
  auth: vi.fn(async () => ({ user: { id: "u1" } })),
  findMany: vi.fn(),
  oppositions: vi.fn(),
  adresses: vi.fn(),
  contacts: vi.fn(),
  resoudre: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: b.auth }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailManuel: { findMany: b.findMany },
    emailOpposition: { findMany: b.oppositions },
    clientContactAdresse: { findMany: b.adresses },
  },
}));
vi.mock("@/server/email-manuel/destinataires", () => ({
  resoudreDestinataires: b.resoudre,
}));
vi.mock("@/server/email-manuel/personne", () => ({ empreintesDesPersonnes: b.contacts }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
// Effacement constaté sur d'autres e-mails : lu sur un vrai Postgres (tests d'intégration).
vi.mock("@/server/email-manuel/information", () => ({ empreintesEffacees: async () => new Set() }));
vi.mock("@/features/email-manuel/actions", () => ({ rejouerAction: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { hashEmailForLookup } from "@/lib/security/email-hash";

import { SectionEmailsManuels } from "../SectionEmailsManuels";

const ADRESSE = "camille@exemple.example";
const HASH = hashEmailForLookup(ADRESSE)!;
const AUTRE = hashEmailForLookup("camille.perso@exemple.example")!;
const TYPES = ["CalendlyEvent", "ApporteurReseau", "Trainer", "Trainee"] as const;

const ligne = {
  id: "e1",
  objet: "Devis",
  statut: "envoye",
  destinataireNom: "Camille Test",
  ecritParId: "u1",
  ecritParNom: "Administrateur",
  creeLe: new Date("2026-12-20T10:00:00Z"),
  misEnFileLe: null,
  envoyeLe: null,
  contactId: null,
  destinataireHash: HASH,
  destinataireChiffre: ADRESSE,
  motif: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("EMAIL_MANUEL_ACTIF", "true");
  b.findMany.mockResolvedValue([ligne]);
  b.oppositions.mockResolvedValue([]);
  b.adresses.mockResolvedValue([]);
  b.contacts.mockImplementation(async (g: { empreintes: string[] }[]) =>
    g.map((p) => p.empreintes),
  );
  b.resoudre.mockResolvedValue({ ok: true, choix: [{ empreintesDeLaPersonne: [HASH] }] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const monter = async (entiteType: (typeof TYPES)[number], role = "admin") => {
  const rendu = await SectionEmailsManuels({ role, entiteType, entiteId: "f1" });
  return rendu === null ? null : render(rendu);
};

describe.each(TYPES)("fiche %s", (entiteType) => {
  it.each([
    ["admin", ""],
    ["super_admin", "false"],
    ["secretaire", "true"],
    ["responsable_qualite", "true"],
  ])("rôle « %s », interrupteur « %s » : rien, aucune lecture", async (role, interrupteur) => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", interrupteur);
    expect(await monter(entiteType, role)).toBeNull();
    for (const lecture of [b.auth, b.findMany, b.oppositions, b.adresses, b.resoudre]) {
      expect(lecture).not.toHaveBeenCalled();
    }
  });

  it("allumé : bouton et historique de CETTE fiche seulement", async () => {
    await monter(entiteType);
    expect(screen.getByRole("button", { name: "Écrire un e-mail" })).toBeTruthy();
    expect(screen.getByText("Devis")).toBeTruthy();
    expect(b.findMany.mock.calls[0]![0].where).toEqual({
      entiteType,
      entiteId: "f1",
      statut: { not: "brouillon" },
    });
  });

  it("effacement demandé sur une autre adresse de la fiche : tout masqué", async () => {
    b.resoudre.mockResolvedValue({ ok: true, choix: [{ empreintesDeLaPersonne: [AUTRE] }] });
    b.oppositions.mockImplementation(async (q: { where: { emailHash: { in: string[] } } }) =>
      q.where.emailHash.in.includes(AUTRE) ? [{ emailHash: AUTRE }] : [],
    );
    const vue = await monter(entiteType);
    expect(vue!.container.textContent).toContain("Personne bloquée");
    expect(vue!.container.textContent).not.toContain("Camille");
  });

  it.each(["supprime", "a_verifier", "inconnu", "aucune_adresse"])(
    "fiche « %s » : tout masqué",
    async (motif) => {
      b.resoudre.mockResolvedValue({ ok: false, motif, message: "x" });
      const vue = await monter(entiteType);
      expect(vue!.container.textContent).toContain("Personne bloquée");
      expect(vue!.container.textContent).not.toContain("Devis");
    },
  );
});

describe("les quatre pages montent la section avec leur type", () => {
  const racine = "src/app/[locale]/(admin)/[adminPrefix]";
  it.each([
    ["contacts/appels/[id]", "CalendlyEvent"],
    ["apporteurs/[id]", "ApporteurReseau"],
    ["qualiopi/formateurs/[id]", "Trainer"],
    ["qualiopi/stagiaires/[id]", "Trainee"],
  ])("%s", (dossier, type) => {
    const source = readFileSync(path.join(process.cwd(), racine, dossier, "page.tsx"), "utf8");
    expect(source.match(/SectionEmailsManuels\(\{/g)).toHaveLength(1);
    expect(source).toContain(`entiteType: "${type}"`);
  });
});
