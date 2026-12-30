/** Une valeur abîmée ne casse pas la console, et un numéro se retrouve quelle que soit son écriture. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ message: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureMessage: m.message }));
vi.mock("@/lib/pii-crypto", () => ({
  PII_DECRYPT_PLACEHOLDER: "[clé absente]",
  decryptPii: (v: string | null) => {
    if (v === "enc:sans-cle") return "[clé absente]";
    if (v?.startsWith("enc:")) throw new Error("format");
    return v;
  },
}));

import { lirePii, VALEUR_ILLISIBLE } from "../pii-tolerante";
import { matchSubmissionSearch } from "../query";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("lirePii", () => {
  it("rend la valeur lisible, et garde null", () => {
    expect(lirePii("Camille", "liste")).toBe("Camille");
    expect(lirePii(null, "liste")).toBeNull();
    expect(m.message).not.toHaveBeenCalled();
  });

  it("valeur abîmée : remplacée et signalée, sans la recopier", () => {
    expect(lirePii("enc:v1:abime", "liste")).toBe(VALEUR_ILLISIBLE);
    expect(m.message).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(m.message.mock.calls)).not.toContain("abime");
  });

  it("clé de chiffrement perdue : un signalement par étape et par minute, pas un par ligne", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2027-01-01T10:00:00Z"));
      for (let i = 0; i < 50; i += 1) lirePii("enc:v1:abime", "export");
      lirePii("enc:v1:abime", "recherche");
      expect(m.message).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(60_000);
      expect(lirePii("enc:v1:abime", "export")).toBe(VALEUR_ILLISIBLE);
      expect(m.message).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clé absente : même mention, jamais le libellé technique", () => {
    expect(lirePii("enc:sans-cle", "sans-cle")).toBe(VALEUR_ILLISIBLE);
    expect(m.message).toHaveBeenCalledTimes(1);
  });

  it("Sentry en panne : la lecture tient quand même", () => {
    m.message.mockImplementationOnce(() => {
      throw new Error("sentry");
    });
    expect(lirePii("enc:v1:abime", "fiche")).toBe(VALEUR_ILLISIBLE);
  });
});

describe("matchSubmissionSearch par téléphone", () => {
  const ligne = {
    contactEmail: "",
    contactName: "Camille",
    companyName: "Atelier 2000",
    contactPhone: "+33639981234",
  };
  it.each(["06 39 98 12 34", "+33 6 39 98", "0033639981234", "1234", "06.39.98"])(
    "trouve %s",
    (terme) => expect(matchSubmissionSearch(ligne, terme)).toBe(true),
  );
  it.each(["123", "07 11 22 33 44", "a1234"])("ne trouve pas %s", (terme) =>
    expect(matchSubmissionSearch(ligne, terme)).toBe(false),
  );
  it("sans numéro, la recherche par nom et par entreprise marche toujours", () => {
    const sans = { ...ligne, contactPhone: null };
    expect(matchSubmissionSearch(sans, "camille")).toBe(true);
    expect(matchSubmissionSearch(sans, "2000")).toBe(true);
    expect(matchSubmissionSearch(sans, "0639")).toBe(false);
  });
});
