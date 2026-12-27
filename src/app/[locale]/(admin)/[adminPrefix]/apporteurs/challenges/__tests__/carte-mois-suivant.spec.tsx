// La carte du mois sans challenge, sur la liste : vue par les administrateurs seulement. Les vraies
// habilitations jouent.
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ role: "admin", mois: "février" as string | null }));

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  listerChallenges: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/challenge-mois-suivant", () => ({
  moisSuivantSansChallenge: async () => h.mois,
}));

import ChallengesPage from "../page";

const afficher = async () =>
  render(
    await ChallengesPage({
      params: Promise.resolve({ adminPrefix: "gestion" }),
      searchParams: Promise.resolve({}),
    }),
  );
const texte = /Le 1er février, la page publique ne montrera aucun challenge\. Pour/;

beforeEach(() => {
  h.role = "admin";
  h.mois = "février";
});

describe("carte du mois sans challenge", () => {
  it.each(["super_admin", "admin"])("montrée au rôle %s", async (role) => {
    h.role = role;
    await afficher();
    expect(screen.getByText(texte)).toBeTruthy();
    // La carte est déjà sur la liste : aucun lien vers la page elle-même.
    expect(document.querySelector('a[href="/fr/gestion/apporteurs/challenges"]')).toBeNull();
  });
  it.each(["editor", "reader", "secretaire", "responsable_qualite"])(
    "cachée au rôle %s",
    async (role) => {
      h.role = role;
      await afficher();
      expect(screen.queryByText(texte)).toBeNull();
    },
  );
  it("absente quand il n'y a rien à dire", async () => {
    h.mois = null;
    await afficher();
    expect(screen.queryByText(texte)).toBeNull();
  });
});
