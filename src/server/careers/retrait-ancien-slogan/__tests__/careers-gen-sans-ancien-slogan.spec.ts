import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detecterAnciensSlogans } from "@/lib/contenu/interdits-publication";

/** Graines des offres d'emploi : aucun ancien slogan, dans aucune chaîne (balises retirées). */
const RACINE = process.cwd();
const fichiers = [
  ...fs
    .readdirSync(path.join(RACINE, "careers-gen"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => `careers-gen/${f}`),
  "careers_seed_input.json",
  "careers_grenoble_input.json",
];

function chaines(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (v && typeof v === "object") return Object.values(v).flatMap(chaines);
  return [];
}

const sansBalises = (s: string) => s.replace(/<[^>]*>/g, "");

describe("graines des offres d'emploi : aucun ancien slogan", () => {
  it("témoin : l'ancien slogan est bien détecté, balises retirées", () => {
    const texte = sansBalises("<p>Nous sommes un <strong>cabinet IA opérationnel</strong>.</p>");
    expect(detecterAnciensSlogans(texte)).toHaveLength(1);
  });

  it("lit bien des fichiers", () => {
    expect(fichiers.length).toBeGreaterThan(2);
  });

  it("aucune chaîne ne porte un ancien slogan", () => {
    const trouves = fichiers.flatMap((f) =>
      chaines(JSON.parse(fs.readFileSync(path.join(RACINE, f), "utf8"))).flatMap((s) =>
        detecterAnciensSlogans(sansBalises(s)).map((d) => `${f} : ${d.extrait}`),
      ),
    );
    expect(trouves).toEqual([]);
  });
});
