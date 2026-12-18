import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { jobsFind, articlesFind, faqFind } = vi.hoisted(() => ({
  jobsFind: vi.fn(),
  articlesFind: vi.fn(),
  faqFind: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: jobsFind },
    articleTranslation: { findMany: articlesFind },
    fAQ: { findMany: faqFind },
  },
}));

import { TERMES_GLOSSAIRE } from "@/content/glossaire-reference";
import {
  chercherDoublonSujet,
  chercherVoisinHorsBlog,
  titresDesGuides,
} from "../controle-doublon-io";

const AVANT = new Date("2026-12-16T10:00:00Z");
const base = { jobId: "j1", jobCreeLe: AVANT, horsBlog: "signaler" as const };
const TITRE = "Alpha beta gamma delta epsilon";

beforeEach(() => {
  jobsFind.mockReset();
  articlesFind.mockReset();
  faqFind.mockReset();
  faqFind.mockResolvedValue([]);
  articlesFind.mockResolvedValue([]);
  jobsFind.mockResolvedValue([]);
});

describe("publication hors blog : signaler au lieu d'annuler", () => {
  it("(a) FAQ identique au titre : pas de doublon, FAQ non lue", async () => {
    faqFind.mockResolvedValue([{ questionFr: TITRE, slug: "faq-x" }]);
    expect(await chercherDoublonSujet({ titre: TITRE, ...base })).toBeNull();
    expect(faqFind).not.toHaveBeenCalled();
  });

  it("(b) terme du glossaire et titre de guide : pas de doublon", async () => {
    const terme = TERMES_GLOSSAIRE[0]!.term;
    expect(await chercherDoublonSujet({ titre: terme, ...base })).toBeNull();
    expect(await chercherDoublonSujet({ titre: titresDesGuides()[0]!, ...base })).toBeNull();
  });

  it("(c) article ET FAQ identiques : doublon d'article, sans genre", async () => {
    articlesFind.mockResolvedValue([{ title: TITRE, slug: "art-x" }]);
    faqFind.mockResolvedValue([{ questionFr: TITRE, slug: "faq-x" }]);
    const d = await chercherDoublonSujet({ titre: TITRE, ...base });
    expect(d?.code).toBe("doublon_publie");
    expect(d?.avec.genre).toBeUndefined();
  });

  it("(d) job en file identique : doublon_en_file", async () => {
    jobsFind.mockResolvedValue([{ inputPayload: { title: TITRE } }]);
    const d = await chercherDoublonSujet({ titre: TITRE, ...base });
    expect(d?.code).toBe("doublon_en_file");
  });

  it("(e) chercherVoisinHorsBlog : FAQ trouvée ; lecture en échec : null", async () => {
    faqFind.mockResolvedValue([{ questionFr: TITRE, slug: "faq-x" }]);
    const v = await chercherVoisinHorsBlog({ titre: TITRE });
    expect(v?.avec.genre).toBe("faq");
    faqFind.mockRejectedValue(new Error("db"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await chercherVoisinHorsBlog({ titre: TITRE })).toBeNull();
    warn.mockRestore();
  });
});

describe("branchement", () => {
  const racine = join(__dirname, "../../../../..");
  const lire = (f: string) => readFileSync(join(racine, f), "utf8");

  it("(f) publication : signaler, voisin après le contrôle et avant la transaction, sans annulation", () => {
    const s = lire("src/server/queue/workers/content-publish-worker.ts");
    expect(s).toContain('horsBlog: "signaler"');
    const garde = s.indexOf("chercherDoublonSujet({");
    const voisin = s.indexOf("chercherVoisinHorsBlog({");
    expect(voisin).toBeGreaterThan(garde);
    expect(voisin).toBeLessThan(s.indexOf("prisma.$transaction"));
    expect(s.slice(voisin, voisin + 600)).not.toContain("cancelled");
  });

  it("(g) rédaction : content-gen-worker inchangé", () => {
    expect(lire("src/server/queue/workers/content-gen-worker.ts")).not.toContain("horsBlog");
  });
});
