// @vitest-environment node
/**
 * REFONTE-494 — CGV au dessin 2027 : MÊMES mots, même ordre, mêmes numéros que le gabarit d'avant ;
 * les versions archivées d'avant ce dessin gardent leur gabarit.
 */
import { describe, expect, it } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";

import { CGV_ARCHIVES } from "@/content/cgv-archives";
import { CGV_VERSION, CGV_VERSION_LIBELLE } from "@/content/cgv-version";
import { getLegal } from "@/content/legal";
import { IDENTITE_LEGALE } from "@/lib/identite-legale-ssot";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import {
  PREMIERE_VERSION_AU_DESSIN_2027,
  decouperTitre,
  numeroActivite,
  produireCgvPdf,
  rendreCgvPdf,
  rendreCgvPdfArchivee,
} from "./cgv-pdf";
import { produireCgvPdfV1 } from "./cgv-pdf-v1";

const fr = getLegal("conditions-generales").fr;

async function pagesDe(pdf: Buffer): Promise<string[]> {
  const proxy = await getDocumentProxy(new Uint8Array(pdf));
  const { text } = await extractText(proxy, { mergePages: false });
  return text;
}

/**
 * Lettres, chiffres et symboles qui changent le sens (€ % < > §) : ponctuation, puces et coupures de
 * ligne ne comptent pas.
 */
const net = (t: string): string => t.normalize("NFKC").replace(/[^\p{L}\p{N}€%<>§]/gu, "");

/** Le texte publié, dans l'ordre, tel que les deux gabarits doivent l'écrire. */
const morceauxPublies: string[] = [
  ...fr.intro.split("\n"),
  ...fr.sections.flatMap((s) => {
    const t = decouperTitre(s.title);
    return [
      ...(t.partie === null ? [] : [t.partie]),
      ...(t.numero === null ? [] : [`Article ${t.numero}`]),
      t.intitule,
      ...s.body.split("\n"),
    ];
  }),
].filter((m) => net(m) !== "");

/** Retire des pages les lignes du cadre (en-tête des suites, pied), puis recolle le corps. */
function corps(pages: string[], cadre: RegExp[]): string {
  return net(
    pages
      .map((p) =>
        p
          .split("\n")
          .filter((l) => !cadre.some((r) => r.test(l)))
          .join("\n"),
      )
      .join("\n"),
  );
}

const CADRE = [
  /^AXION IA SAS —/,
  /^contact@axion-ia\.com/,
  /^Conditions générales de vente$/,
  /^Conditions générales de vente · Axion-IA/,
  /^Axion-IA\.com\s*·/,
  /^Nous transformons votre entreprise/,
  /^L’IA est le moyen/,
];

describe("PDF des conditions générales au dessin 2027", () => {
  it("écrit tout le texte publié, dans le même ordre, comme le gabarit d'avant", async () => {
    const [neuf, avant] = await Promise.all(
      [produireCgvPdf, produireCgvPdfV1].map(async (f) =>
        pagesDe(await f(fr, CGV_VERSION, CGV_VERSION_LIBELLE)),
      ),
    );
    for (const pages of [neuf!, avant!]) {
      const texte = corps(pages, CADRE);
      let ici = 0;
      for (const morceau of morceauxPublies) {
        const trouve = texte.indexOf(net(morceau), ici);
        expect(trouve, morceau.slice(0, 80)).toBeGreaterThanOrEqual(0);
        ici = trouve + net(morceau).length;
      }
    }
    // Le titre et la version, en tête, sont ceux d'avant.
    expect(corps(neuf!, CADRE)).toContain(
      net(`${fr.title} ${fr.titleEm ?? ""} Version du ${CGV_VERSION_LIBELLE} (${CGV_VERSION})`),
    );
    // Aucun mot de plus que ceux du texte publié (hors cadre) : le corps n'ajoute rien.
    const publie = net(morceauxPublies.join(""));
    expect(corps(neuf!, CADRE).length).toBeLessThan(publie.length + 80);
  }, 120_000);

  it("porte au pied le SIRET, le numéro d'activité du texte, la version et le slogan", async () => {
    const pages = await pagesDe(await produireCgvPdf(fr, CGV_VERSION, CGV_VERSION_LIBELLE));
    const n = pages.length;
    pages.forEach((p, i) => {
      expect(p).toContain(`SIRET ${IDENTITE_LEGALE.siret}`);
      expect(p).toContain(`version du ${CGV_VERSION_LIBELLE}`);
      expect(p).toContain(`Page ${i + 1}/${n}`);
    });
    expect(numeroActivite(fr)).toMatch(/^\d{11}$/);
    expect(pages[0]).toContain(`NDA ${numeroActivite(fr)}`);
    expect(net(pages[0]!)).toContain(net(SLOGAN_AXION_COURT));
  }, 120_000);

  it("sans numéro d'activité dans le texte, le pied ne l'invente pas", () => {
    expect(numeroActivite({ ...fr, sections: [] })).toBeNull();
  });

  it("la comparaison garde les symboles qui changent le sens", () => {
    expect(net("§ 3 : < 5 % de 10 € > 0.")).toBe("§3<5%de10€>0");
  });

  it("une version archivée d'avant ce dessin garde l'ancien gabarit, pas la version en vigueur", async () => {
    const version = Object.keys(CGV_ARCHIVES)[0]!;
    expect(version.slice(0, 10) < PREMIERE_VERSION_AU_DESSIN_2027).toBe(true);
    const [archivee, enVigueur] = await Promise.all(
      [rendreCgvPdfArchivee(version), rendreCgvPdf()].map(async (p) => pagesDe((await p)!)),
    );
    const marques = [`SIRET ${IDENTITE_LEGALE.siret}`, net(SLOGAN_AXION_COURT)];
    for (const page of archivee!) {
      expect(page).not.toContain(marques[0]);
      expect(net(page)).not.toContain(marques[1]);
    }
    expect(enVigueur![0]).toContain(marques[0]);
    expect(net(enVigueur![0]!)).toContain(marques[1]);
    expect(await rendreCgvPdfArchivee("2000-01-01")).toBeNull();
  }, 120_000);

  it("la version en vigueur est au nouveau dessin", () => {
    expect(CGV_VERSION.slice(0, 10) >= PREMIERE_VERSION_AU_DESSIN_2027).toBe(true);
  });
});
