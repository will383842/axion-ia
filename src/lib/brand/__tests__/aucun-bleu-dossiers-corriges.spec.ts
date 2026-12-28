/**
 * Les couleurs corrigées ne reviennent pas (charte Axion-IA.com § 4 et § 18 : aucun bleu, jetons de la charte).
 */
import { readdirSync, readFileSync } from "node:fs";
import { basename, posix } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIERS = [
  "src/components/portail",
  "src/components/espace-formateur",
  "src/components/forms",
];
/** Pris par d'autres chantiers : rouges et ambres encore tolérés là, jamais de bleu. */
const EN_ATTENTE = new Set([
  "JobApplicationForm.tsx",
  "CompleterCandidatureForm.tsx",
  "DeposerVideos.tsx",
]);
/** « bleu ciel » voulu sur la page partenaires. */
const EXCEPTION_REFONTE = "partenaires.css";

function fichiers(dossier: string, extensions: RegExp): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = posix.join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers(chemin, extensions);
    return extensions.test(e.name) && !/\.(spec|test)\./.test(e.name) ? [chemin] : [];
  });
}

const UTILITAIRE =
  "(?:bg|text|border(?:-[trblxy])?|ring(?:-offset)?|outline|fill|stroke|divide|from|via|to|accent|decoration|shadow|caret|placeholder)";
const BLEU = new RegExp(
  `\\b${UTILITAIRE}-(?:(?:blue|sky|indigo|cyan)-\\d{2,3}|primary(?:-[a-z0-9]+)?|info)(?![\\w-])`,
  "g",
);
const HORS_CHARTE = new RegExp(
  `\\b${UTILITAIRE}-(?:(?:red|rose|green|emerald|teal|amber|yellow|orange|neutral|gray|slate|zinc|stone|violet|purple|pink|fuchsia)-\\d{2,3}|accent-(?:red|green|yellow|blue))(?![\\w-])`,
  "g",
);

/** Teinte de 170° à 260° et saturation de plus de 25 % (charte § 18). */
function estBleu(hex: string): boolean {
  const h = hex.length <= 4 ? [...hex.slice(0, 3)].map((c) => c + c).join("") : hex.slice(0, 6);
  const [r, v, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [
    number,
    number,
    number,
  ];
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const d = max - min;
  if (d === 0) return false;
  const saturation = d / (1 - Math.abs(max + min - 1));
  const base = max === r ? ((v - b) / d) % 6 : max === v ? (b - r) / d + 2 : (r - v) / d + 4;
  const teinte = (base * 60 + 360) % 360;
  return teinte >= 170 && teinte <= 260 && saturation > 0.25;
}

function trouves(liste: string[], motif: RegExp): string[] {
  return liste.flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(motif)].map((m) => `${f} : ${m[0]}`),
  );
}

describe("couleurs de la charte dans les dossiers corrigés", () => {
  const sources = DOSSIERS.flatMap((d) => fichiers(d, /\.tsx?$/));

  it("lit bien les trois dossiers (sinon la garde ne regarde rien)", () => {
    for (const d of DOSSIERS) expect(sources.some((f) => f.startsWith(d))).toBe(true);
  });

  it("aucune classe bleue ni *-primary", () => {
    expect(trouves(sources, BLEU)).toEqual([]);
  });

  it("aucune couleur Tailwind hors charte", () => {
    const corriges = sources.filter((f) => !EN_ATTENTE.has(basename(f)));
    expect(trouves(corriges, HORS_CHARTE)).toEqual([]);
  });

  it("reconnaît un bleu, pas les teintes de la charte", () => {
    expect(["1a4dd9", "0f5c8a", "dbeffb"].filter(estBleu)).toHaveLength(3);
    expect(["b23f16", "faf8f3", "14100e", "1c5b38", "8c1d5e", "524b41"].filter(estBleu)).toEqual(
      [],
    );
  });

  it("aucun hexadécimal bleu dans public/refonte (hors partenaires.css)", () => {
    const feuilles = fichiers("public/refonte", /\.(css|svg|js|html)$/);
    expect(feuilles.length).toBeGreaterThan(50);
    const bleus = feuilles
      .filter((f) => !f.endsWith(EXCEPTION_REFONTE))
      .flatMap((f) =>
        [
          ...readFileSync(f, "utf8").matchAll(
            /(?<![\w&])#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi,
          ),
        ]
          .filter((m) => estBleu(m[1]!))
          .map((m) => `${f} : ${m[0]}`),
      );
    expect(bleus).toEqual([]);
  });
});
