/**
 * @vitest-environment node
 *
 * Sous tsx (worker), `import * as Sentry from "@sentry/nextjs"` n'expose pas `captureException`.
 * L'aide commune ne doit ni lever, ni perdre l'appel quand le module en est bien muni.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { etat } = vi.hoisted(() => ({
  etat: { exc: undefined as undefined | ((...a: unknown[]) => unknown) },
}));

vi.mock("@sentry/nextjs", () => ({
  init: () => undefined,
  get captureException() {
    return etat.exc;
  },
}));

import { capturerException, capturerMessage } from "../sentry-capture";

beforeEach(() => {
  etat.exc = undefined;
});

describe("sentry-capture", () => {
  it("🔴 module SANS captureException au premier niveau : ne lève pas", () => {
    expect(() => capturerException(new Error("x"), { tags: { a: "b" } })).not.toThrow();
    expect(() => capturerMessage("m", { level: "warning" })).not.toThrow();
  });

  it("module muni de captureException : l'appel est transmis tel quel", () => {
    const exc = vi.fn();
    etat.exc = exc;
    const e = new Error("x");
    capturerException(e, { tags: { a: "b" } });
    expect(exc).toHaveBeenCalledWith(e, { tags: { a: "b" } });
  });

  it("une fonction Sentry qui lève ne remonte pas à l'appelant", () => {
    etat.exc = () => {
      throw new Error("sentry down");
    };
    expect(() => capturerException(new Error("x"))).not.toThrow();
  });
});
