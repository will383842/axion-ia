// Ancienne mise en page des deux pages à jeton : « invalide » et « expiré » proposent de nous écrire, AVEC le lien.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const m = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: async () => false }));
vi.mock("@/server/reviews/invitation-lecture", async (original) => ({
  ...(await original<typeof import("@/server/reviews/invitation-lecture")>()),
  lireInvitation: m.lire,
}));
vi.mock("@/server/reviews/lien-google", () => ({ lireLienGoogle: async () => null }));
vi.mock("@/features/review-submission/actions-invitation", () => ({
  donnerAvisParInvitationAction: async () => null,
}));
vi.mock("@/features/avis-collaborateurs/actions", () => ({
  donnerAvisCollaborateurAction: async () => null,
}));

import PageClient from "@/app/[locale]/avis/donner/[id]/[jeton]/page";
import PageCollaborateur from "@/app/[locale]/avis/collaborateur/[id]/[jeton]/page";

const LIEN = /<a href="\/fr\/contact"[^>]*>\s*Nous écrire\s*<\/a>/;

describe.each([
  ["donner", PageClient],
  ["collaborateur", PageCollaborateur],
] as const)("/avis/%s, ancienne mise en page", (_nom, Page) => {
  const rendre = async (etat: string) => {
    m.lire.mockResolvedValue({ ok: false, etat });
    return renderToStaticMarkup(
      await Page({
        params: Promise.resolve({ locale: "fr", id: "i", jeton: "j" }),
        searchParams: Promise.resolve({}),
      }),
    );
  };
  beforeEach(() => vi.clearAllMocks());

  it.each(["invalide", "expiree"])("« %s » : un lien vers la page de contact", async (etat) => {
    expect(await rendre(etat)).toMatch(LIEN);
  });
  it.each(["utilisee", "revoquee", "indisponible"])("« %s » : pas de lien", async (etat) => {
    expect(await rendre(etat)).not.toMatch(LIEN);
  });
});
