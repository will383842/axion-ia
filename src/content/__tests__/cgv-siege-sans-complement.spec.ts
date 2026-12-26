/**
 * CGV du 26 décembre 2026 : l'article 1.1 donne l'adresse du siège sans le complément de
 * domiciliation. Rien d'autre ne change que cette adresse et la date de la version, dans les deux
 * variantes (normale et certifiée « -f »).
 *
 * Le texte du 26/12 est lu dans l'archive une fois sorti de vigueur : ce test reste donc valable
 * après la version suivante, à condition d'archiver les deux variantes.
 */
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { texteArchiveCgv } from "@/content/cgv-archives";

const VARIANTES = [
  {
    nom: "normale",
    certifiee: "",
    suffixe: "",
    empreinteDu17: "78a1eed7c374624631e571f7cc8bca37e9d3fd4881d64a72fd3fee5f22f5691d",
  },
  {
    nom: "certifiée",
    certifiee: "true",
    suffixe: "-f",
    empreinteDu17: "00be46f0f5206adb29bf4242279bdca0e9b7cc260acbffd0457518663cf360da",
  },
] as const;

/** Remplace `avant` par `apres` en exigeant le nombre exact d'occurrences. */
function remplacer(texte: string, avant: string, apres: string, occurrences: number): string {
  const morceaux = texte.split(avant);
  expect(morceaux.length - 1, `occurrences de « ${avant} »`).toBe(occurrences);
  return morceaux.join(apres);
}

function texteDu17(suffixe: string): string {
  const archive = texteArchiveCgv(`2026-12-17${suffixe}`);
  expect(archive).not.toBeNull();
  return JSON.stringify(archive!.fr);
}

async function texteDu26(certifiee: string, suffixe: string): Promise<string> {
  vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", certifiee);
  vi.resetModules();
  const { CGV_VERSION } = await import("@/content/cgv-version");
  const version = `2026-12-26${suffixe}`;
  if (CGV_VERSION === version) {
    const { texteCanoniqueCgv } = await import("@/content/cgv-empreinte");
    return texteCanoniqueCgv();
  }
  const archive = texteArchiveCgv(version);
  expect(archive, `la version ${version} doit être archivée`).not.toBeNull();
  return JSON.stringify(archive!.fr);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe.each(VARIANTES)(
  "CGV du 26 décembre 2026, variante $nom",
  ({ certifiee, suffixe, empreinteDu17 }) => {
    it("le texte archivé du 17 décembre garde son empreinte et son ancienne adresse", () => {
      const ancien = texteDu17(suffixe);
      expect(createHash("sha256").update(ancien, "utf8").digest("hex")).toBe(empreinteDu17);
      expect(ancien).toContain("11 Avenue Paul Verlaine, ELITE BUREAUX - boîte 53, 38100 Grenoble");
    });

    it("le nouveau texte ne contient ni « boîte 53 » ni « ELITE BUREAUX »", async () => {
      const nouveau = await texteDu26(certifiee, suffixe);
      expect(nouveau).not.toMatch(/bo[iî]te\s*53/i);
      expect(nouveau).not.toMatch(/elite\s*bureaux/i);
      expect(nouveau).toContain(
        "dont le siège est situé 11 Avenue Paul Verlaine, 38100 Grenoble, numéro de TVA",
      );
    });

    it("seules l'adresse de l'article 1.1 et la date de la version diffèrent", async () => {
      const nouveau = await texteDu26(certifiee, suffixe);
      const sansComplement = remplacer(
        texteDu17(suffixe),
        "11 Avenue Paul Verlaine, ELITE BUREAUX - boîte 53, 38100 Grenoble",
        "11 Avenue Paul Verlaine, 38100 Grenoble",
        1,
      );
      // La date de version figure dans l'introduction et dans la description de la page.
      const attendu = remplacer(sansComplement, "17 décembre 2026", "26 décembre 2026", 2);
      expect(nouveau).toBe(attendu);
    });
  },
);
