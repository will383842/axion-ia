// @vitest-environment node
// Les faits de la loi européenne sur l'IA vivent dans `LOI_IA_FAITS` : la fiche S04 et sa version neutre les lisent,
// et ce test les compare à ce que les deux fiches contiennent vraiment (dates, plafonds, mise à jour, sources).
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { genererFicheLoiIaNeutre } from "../fiche-loi-ia-neutre-pdf";
import { TAILLE_FICHE } from "../fiche-prospect-pdf";
import { ficheLoiIa } from "../fiches/loi-ia";
import {
  LOI_IA_FAITS,
  LOI_IA_MENTION,
  LOI_IA_NOTE_MARQUAGE,
  LOI_IA_SANCTIONS,
  dateEnToutesLettres,
} from "../fiches/loi-ia-faits";
import { ficheLoiIaNeutre } from "../fiches/loi-ia-neutre";
import type { FicheTextes } from "../types";

function chaines(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (Array.isArray(v)) return v.flatMap(chaines);
  if (v && typeof v === "object") return Object.values(v).flatMap(chaines);
  return [];
}
/** Le texte imprimé seulement : ni clé technique (`cle`, `audience`…), ni type de bloc. */
const texteDe = (f: FicheTextes): string => {
  const { cle: _c, audience: _a, carteStyle: _s, ...imprime } = f;
  return chaines(imprime).join("\n");
};

const D = LOI_IA_FAITS.dates;
const MOIS = "janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre";

describe("LOI_IA_FAITS : les valeurs de référence", () => {
  it("dates, plafonds et date de mise à jour (vérifiés sur le Journal officiel de l'UE le 09/12/2026)", () => {
    expect(LOI_IA_FAITS.dates).toEqual({
      interdictionsEtMaitrise: "02/02/2025",
      usageGeneral: "02/08/2025",
      applicationGenerale: "02/08/2026",
      marquageOutilsExistants: "02/12/2026",
      usagesSensibles: "02/12/2027",
      produitsReglementes: "02/08/2028",
    });
    expect(LOI_IA_FAITS.sanctions).toEqual({
      pratiquesInterdites: { millionsEuros: 35, pourcent: 7 },
      autresObligations: { millionsEuros: 15, pourcent: 3 },
    });
    expect(LOI_IA_FAITS.miseAJour).toBe("09/12/2026");
    expect(LOI_IA_FAITS.texte).toBe(
      "règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744",
    );
  });
  it("dateEnToutesLettres", () => {
    expect(dateEnToutesLettres("02/02/2025")).toBe("2 février 2025");
    expect(dateEnToutesLettres("02/12/2027")).toBe("2 décembre 2027");
    expect(dateEnToutesLettres("01/08/2026")).toBe("1er août 2026");
    expect(() => dateEnToutesLettres("n'importe quoi")).toThrow();
  });
});

describe.each([
  ["S04", ficheLoiIa()],
  ["version neutre", ficheLoiIaNeutre()],
])("la fiche Loi IA (%s) dit exactement les faits de LOI_IA_FAITS", (_nom, f) => {
  const texte = texteDe(f);
  it("chaque date de la fiche est un fait connu, et les dates de la frise y figurent", () => {
    const connues = Object.values(D).map(dateEnToutesLettres);
    const presentes = [
      ...texte.matchAll(new RegExp(`\\b\\d{1,2}(?:er)? (?:${MOIS}) \\d{4}\\b`, "g")),
    ].map((m) => m[0]);
    expect(presentes.length).toBeGreaterThan(0);
    for (const d of presentes) expect(connues).toContain(d);
    for (const d of [
      D.interdictionsEtMaitrise,
      D.applicationGenerale,
      D.marquageOutilsExistants,
      D.usagesSensibles,
      D.produitsReglementes,
    ])
      expect(texte).toContain(dateEnToutesLettres(d));
    expect(f.cartes.map((c) => c.etiquette)).toEqual([
      dateEnToutesLettres(D.interdictionsEtMaitrise),
      dateEnToutesLettres(D.applicationGenerale),
      dateEnToutesLettres(D.usagesSensibles),
      dateEnToutesLettres(D.produitsReglementes),
    ]);
  });
  it("les plafonds de sanction : 35 M€ / 7 % et 15 M€ / 3 %, rien d'autre", () => {
    const { pratiquesInterdites: p, autresObligations: a } = LOI_IA_FAITS.sanctions;
    expect(texte).toContain(
      `${p.millionsEuros} M€ ou ${p.pourcent} % du chiffre d’affaires mondial`,
    );
    expect(texte).toContain(`${a.millionsEuros} M€ ou ${a.pourcent} %`);
    expect((texte.match(/\d+\s?M€/g) ?? []).map((x) => x.replace(/\s/g, ""))).toEqual([
      `${p.millionsEuros}M€`,
      `${a.millionsEuros}M€`,
    ]);
    expect(texte.replace(/\n/g, " ")).toContain(LOI_IA_SANCTIONS);
    expect(texte).not.toMatch(/usages sensibles\s*:\s*15/i);
  });
  it("mention : information générale, mise à jour 09/12/2026, texte cité, aucune date de la Commission", () => {
    expect(f.bonus).toBe(`${LOI_IA_NOTE_MARQUAGE}\n${LOI_IA_MENTION}`);
    expect(LOI_IA_MENTION).toBe(
      "Information générale, à jour au 09/12/2026, ne remplace pas un conseil juridique. Sources : règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744.",
    );
    expect(texte).not.toMatch(/Commission européenne,|26\/11\/2026|27\/11\/2026/);
    const jjmmaaaa = texte.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) ?? [];
    expect(new Set(jjmmaaaa)).toEqual(new Set([LOI_IA_FAITS.miseAJour]));
  });
  it("transparence : le marquage technique est l'affaire de l'éditeur ; l'entreprise signale ce qu'elle diffuse", () => {
    expect(texte).toMatch(
      /Vous diffusez une image, une vidéo ou un son truqués par IA : signalez-le/,
    );
    expect(texte).toMatch(/l’obligation pèse d’abord sur l’éditeur ; l’afficher reste le plus sûr/);
    expect(texte).toMatch(
      /marquage technique des contenus générés par IA est une obligation de l’éditeur de l’outil, au plus tard le 2 décembre 2026 pour les outils déjà sur le marché/,
    );
    expect(texte).not.toMatch(/vous devez marquer|à vous de marquer/i);
  });
  it("jamais « apporteur d'affaires » ni « indépendant »", () => {
    expect(texte).not.toMatch(/apporteu|indépendan|freelance/i);
  });
});

describe("la version neutre et S04 disent la même chose", () => {
  it("mêmes cartes, mêmes blocs, même mention : seuls l'identité et l'appel diffèrent", () => {
    const s04 = ficheLoiIa();
    const neutre = ficheLoiIaNeutre();
    expect(neutre.hero).toEqual(s04.hero);
    expect(neutre.cartes).toEqual(s04.cartes);
    expect(neutre.avant).toEqual(s04.avant);
    expect(neutre.apres).toEqual(s04.apres);
    expect(neutre.bonus).toBe(s04.bonus);
    expect(neutre.carteStyle).toBe(s04.carteStyle);
    expect(neutre.appel).toBeUndefined();
  });
  it("le PDF neutre : une page A4 exacte, sans contact ni identité, mention Axion-IA.com", async () => {
    const pdf = await genererFicheLoiIaNeutre();
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    const brut = pdf.toString("latin1");
    expect(brut.match(/\/Type\s*\/Page\b/g)?.length).toBe(1);
    const m = /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(brut);
    expect(Number(m?.[1])).toBeCloseTo(TAILLE_FICHE[0], 1);
    expect(Number(m?.[2])).toBeCloseTo(TAILLE_FICHE[1], 1);
    if (spawnSync("pdftotext", ["-v"]).error !== undefined) return; // poppler absent : texte non relu
    const dossier = mkdtempSync(join(tmpdir(), "loi-neutre-"));
    try {
      writeFileSync(join(dossier, "f.pdf"), pdf);
      const out = spawnSync("pdftotext", ["-layout", join(dossier, "f.pdf"), "-"], {
        encoding: "utf8",
      }).stdout.replace(/\s+/g, " ");
      expect(out).toContain("Axion-IA.com");
      expect(out).toContain(LOI_IA_FAITS.miseAJour);
      expect(out).not.toMatch(/Votre contact|Collaborat|apporteu|indépendan/i);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
