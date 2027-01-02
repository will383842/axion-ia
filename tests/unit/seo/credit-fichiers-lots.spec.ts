// @vitest-environment node
/**
 * Chaque fichier des lots de `docs/image-bank` porte son titulaire, son crédit et l'adresse de sa
 * licence, et son empreinte est à jour. Correctif : `scripts/image-bank/crediter-lots.mts`.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lireXmpAvif } from "@/server/image-bank/xmp-avif";
import { lireXmpWebp } from "@/server/image-bank/xmp-webp";

type Fiche = { slug: string; module: string; copyright: string; licence?: string };
const { LOTS_SUPPLEMENTAIRES, licenceDe } = createRequire(import.meta.url)(
  join(process.cwd(), "scripts", "seed-images.cjs"),
) as {
  LOTS_SUPPLEMENTAIRES: Array<{ dossier: string; facultatif?: boolean }>;
  licenceDe: (f: Fiche) => { licenseType: string; licenseUrl: string | null };
};
const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin));
const empreintes = JSON.parse(
  lire("docs/image-bank/empreintes-fichiers-lots.json").toString("utf8"),
) as Record<string, string>;

// Tout lot présent dans le dépôt, `facultatif` compris : ses fichiers sont en ligne.
const lots = ["williams", ...LOTS_SUPPLEMENTAIRES.map((l) => l.dossier)].filter((dossier) =>
  existsSync(join(process.cwd(), "docs", "image-bank", dossier, "fiches.json")),
);

describe.each(lots)("lot %s : fichiers crédités", (lot) => {
  const fiches = JSON.parse(lire(`docs/image-bank/${lot}/fiches.json`).toString("utf8")) as Fiche[];
  const fichiers = fiches.flatMap((f) =>
    [".webp", "-thumb.webp", ".avif"].map((s) => ({
      f,
      chemin: `public/images/${f.slug}${s}`,
    })),
  );

  it("crédit (et, si une licence est annoncée, titulaire et adresse) dans chaque fichier", () => {
    const defauts = fichiers.filter(({ f, chemin }) => {
      const octets = lire(chemin);
      const xmp = (chemin.endsWith(".avif") ? lireXmpAvif : lireXmpWebp)(octets) ?? "";
      const { licenseType, licenseUrl } = licenceDe(f);
      // Origine non prouvée : crédit seul, ni titulaire ni licence dans le fichier.
      if (licenseType === "no-license-announced") {
        return !(
          xmp.includes("<photoshop:Credit>Axion-IA.com</photoshop:Credit>") &&
          !/WebStatement|creativecommons|UsageTerms|CopyrightOwner|dc:rights|©/.test(xmp)
        );
      }
      return !(
        xmp.includes(`${f.copyright} — `) &&
        xmp.includes("<photoshop:Credit>Axion-IA.com</photoshop:Credit>") &&
        xmp.includes("<plus:CopyrightOwnerName>Axion IA SAS</plus:CopyrightOwnerName>") &&
        (licenseUrl
          ? xmp.includes(`<xmpRights:WebStatement>${licenseUrl}</xmpRights:WebStatement>`)
          : !/WebStatement|creativecommons/.test(xmp) && xmp.includes("UsageTerms"))
      );
    });
    expect(defauts.map((d) => d.chemin)).toEqual([]);
  });

  it("empreintes à jour", () => {
    const faux = fichiers.filter(
      ({ chemin }) =>
        empreintes[chemin] !== createHash("sha256").update(lire(chemin)).digest("hex"),
    );
    expect(faux.map((d) => d.chemin)).toEqual([]);
  });
});
