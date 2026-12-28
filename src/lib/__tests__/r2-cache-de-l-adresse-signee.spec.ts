// @vitest-environment node
/** L'adresse signée porte la consigne de cache, à la demande seulement : R2 n'obéit qu'à ce qui est signé. */
import { beforeEach, expect, it, vi } from "vitest";

import { getSignedUrlR2 } from "@/lib/r2-storage";

beforeEach(() => {
  vi.stubEnv("R2_ACCOUNT_ID", "compte-d-essai");
  vi.stubEnv("R2_ACCESS_KEY_ID", "cle-d-essai");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret-d-essai");
  vi.stubEnv("R2_BUCKET_NAME", "essai");
});
const parametres = async (options?: Parameters<typeof getSignedUrlR2>[2]) =>
  new URL(await getSignedUrlR2("documents/essai.pdf", 60, options)).searchParams;

it("la consigne demandée est signée, avec le nom du fichier", async () => {
  const p = await parametres({
    cacheControl: "private, no-store",
    fichier: { nom: "essai.pdf", disposition: "inline" },
  });
  expect(p.get("response-cache-control")).toBe("private, no-store");
  expect(p.get("response-content-disposition")).toContain("essai.pdf");
});

it("sans l'option, l'adresse des autres appels ne change pas", async () => {
  expect((await parametres()).has("response-cache-control")).toBe(false);
  const p = await parametres({ fichier: { nom: "essai.pdf", disposition: "inline" } });
  expect(p.has("response-cache-control")).toBe(false);
});
