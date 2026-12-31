// Vrai jeton (aucun simulacre de `preview-token`) : absent, faux, périmé ou d'un autre job = refusé.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { contentGenJob: { findUnique } } }));

import { createPreviewToken } from "@/server/content-gen/shared/preview-token";
import { GET } from "../route";

const appeler = (requete: string, jobId = "j1") =>
  GET(new Request(`http://x/api/content-gen/preview/${jobId}${requete}`) as never, {
    params: Promise.resolve({ jobId }),
  });

describe("route d'aperçu d'un job", () => {
  beforeEach(() => {
    findUnique.mockReset();
    findUnique.mockResolvedValue({ outputJsonRaw: { title: "T" } });
  });

  it("refuse le jeton absent, faux, périmé ou d'un autre job, sans lire la base", async () => {
    // Dernier caractère toujours DIFFÉRENT du vrai : un remplacement fixe tombait juste une fois sur 256.
    const vrai = createPreviewToken("j1");
    const jetonAltere = `${vrai.slice(0, -1)}${vrai.endsWith("0") ? "1" : "0"}`;
    for (const requete of [
      "",
      "?t=faux",
      `?t=${createPreviewToken("j1", -10)}`,
      `?t=${createPreviewToken("j2")}`,
      `?t=${jetonAltere}`,
    ]) {
      expect((await appeler(requete)).status, requete).toBe(401);
    }
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("jeton valide : renvoie vers la page d'aperçu, même jeton, sans cache ni indexation", async () => {
    const t = createPreviewToken("j1");
    const res = await appeler(`?t=${t}`);
    expect(res.status).toBe(307);
    expect(res.headers.get("Location")).toBe(`/fr/apercu-contenu/j1?t=${encodeURIComponent(t)}`);
    expect(res.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("job sans sortie : 404", async () => {
    findUnique.mockResolvedValue(null);
    expect((await appeler(`?t=${createPreviewToken("j1")}`)).status).toBe(404);
  });
});
