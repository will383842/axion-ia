/**
 * qa_derived sans mot-clé : échec déterministe, donc NON rejouable (UnrecoverableError :
 * BullMQ ne relance pas), comme les plans tronqués des générateurs blog.
 */
import { describe, it, expect } from "vitest";
import { UnrecoverableError } from "bullmq";
import { qaDerivedGenerator } from "../qa-derived";
import type { GeneratorBaseInput } from "../types";

describe("qa_derived sans mot-clé", () => {
  it("lève une UnrecoverableError (pas de relance inutile)", async () => {
    const err = await qaDerivedGenerator
      .generate({ jobId: "j1", contentType: "qa_derived" } as unknown as GeneratorBaseInput)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnrecoverableError);
    expect((err as Error).message).toMatch(/primaryKeyword/);
  });
});
