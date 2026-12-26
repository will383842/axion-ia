// @vitest-environment node
/** La FAQ « eti-grands-comptes » n'existe plus : 301 vers le hub FAQ, en un saut. */
import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";

describe("/fr/faq/eti-grands-comptes", () => {
  it.each(["/fr/faq/eti-grands-comptes", "/en/faq/eti-grands-comptes", "/faq/eti-grands-comptes"])(
    "%s → 301 /fr/faq",
    async (source) => {
      const regle = (await nextConfig.redirects!()).find((r) => r.source === source);
      expect(regle).toMatchObject({ destination: "/fr/faq", statusCode: 301 });
    },
  );
});
