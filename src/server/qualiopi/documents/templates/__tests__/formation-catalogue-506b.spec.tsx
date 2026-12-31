// @vitest-environment node

/** REFONTE-506 : programme des formations 12 à 22 du catalogue. */

import { beforeAll, describe, vi } from "vitest";

vi.mock("@/lib/r2-storage", () => ({
  getSignedUrlR2: vi.fn(),
  isR2Configured: () => false,
  uploadToR2: vi.fn(),
}));

import { registerPdfTestFontsFallback } from "../../register-pdf-test-fonts";
import { essaisCatalogue } from "./formation-catalogue-506.spec-util";

beforeAll(() => {
  registerPdfTestFontsFallback();
});

describe("REFONTE-506 : programme, formations du catalogue", () => {
  essaisCatalogue(11, 22);
});
