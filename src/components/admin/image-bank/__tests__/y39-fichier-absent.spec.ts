/** Y39 : fichier absent au dépôt d'image = « Fichier requis. ». */
import { describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u1", role: "admin" } }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { uploadImageAction } from "@/server/actions/image-bank/upload.action";

describe("dépôt d'image", () => {
  it.each([
    ["absent", undefined],
    ["vide et sans nom", new File([], "")],
    ["vide, tel que le serveur le reçoit d'un navigateur", new File([], "undefined")],
  ])("fichier %s : « Fichier requis. »", async (_nom, fichier) => {
    const f = new FormData();
    f.set("title", "Un titre");
    if (fichier) f.set("file", fichier);
    const r = await uploadImageAction(f);
    expect(r.success ? undefined : r.fieldErrors?.file).toEqual(["Fichier requis."]);
  });
});
