/**
 * `lireApercu()` : l'aperçu de la refonte est réservé aux admins.
 *  - sans cookie d'aperçu (draftMode éteint) : faux, et `auth()` n'est JAMAIS appelé (le public reste statique) ;
 *  - aperçu activé + session non admin (ou absente) : faux ;
 *  - toute exception (hors contexte de requête, génération statique) : faux ;
 *  - aperçu activé + admin ou super_admin : vrai.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const draftMode = vi.fn();
const auth = vi.fn();

vi.mock("next/headers", () => ({ draftMode: () => draftMode() }));
vi.mock("@/auth", () => ({ auth: () => auth() }));

import { lireApercu } from "../apercu";

beforeEach(() => {
  draftMode.mockReset();
  auth.mockReset();
});

describe("lireApercu", () => {
  it("sans draftMode : faux, auth() n'est jamais appelé", async () => {
    draftMode.mockResolvedValue({ isEnabled: false });
    await expect(lireApercu()).resolves.toBe(false);
    expect(auth).not.toHaveBeenCalled();
  });

  it("draftMode + session non admin : faux", async () => {
    draftMode.mockResolvedValue({ isEnabled: true });
    for (const session of [{ user: { role: "formateur" } }, { user: {} }, null, undefined]) {
      auth.mockResolvedValueOnce(session);
      await expect(lireApercu()).resolves.toBe(false);
    }
    expect(auth).toHaveBeenCalledTimes(4);
  });

  it("une exception (draftMode ou auth) : faux, sans jeter", async () => {
    draftMode.mockRejectedValueOnce(new Error("hors requête"));
    await expect(lireApercu()).resolves.toBe(false);
    draftMode.mockResolvedValue({ isEnabled: true });
    auth.mockRejectedValueOnce(new Error("session illisible"));
    await expect(lireApercu()).resolves.toBe(false);
  });

  it("draftMode + admin ou super_admin : vrai", async () => {
    draftMode.mockResolvedValue({ isEnabled: true });
    for (const role of ["admin", "super_admin"]) {
      auth.mockResolvedValueOnce({ user: { role } });
      await expect(lireApercu()).resolves.toBe(true);
    }
  });
});
