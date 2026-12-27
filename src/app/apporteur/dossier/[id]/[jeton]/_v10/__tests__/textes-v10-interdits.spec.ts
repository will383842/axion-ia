// Lot 2-F2 : TOUS les textes du nouvel espace (chaînes, et fonctions de texte appelées avec des valeurs
// inventées) passent la liste des interdits, et aucun n'invite à annoncer un prix ou un seuil au client :
// certaines versions de contrat en vigueur l'interdisent (articles 8.3 et 22 bis.3), aucun texte ne le fait.
import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { INTERDITS_V10_TEXTES } from "./interdits";

const DOSSIER = path.join(__dirname, "..", "textes-v10");
const FICHIERS = readdirSync(DOSSIER).filter((f) => f.endsWith(".ts"));

const INVITATIONS_AU_PRIX: ReadonlyArray<RegExp> = [
  /(annoncez|indiquez|donnez|dites|communiquez|rappelez|précisez)[^.]{0,60}\b(prix|tarifs?|montant de la commande)\b/i,
  /10[\s\u00a0\u202f]?000[\s\u00a0\u202f]?(€|euros)/i,
];

function textes(valeur: unknown, sortie: string[]): void {
  if (typeof valeur === "string") sortie.push(valeur);
  else if (typeof valeur === "function") {
    try {
      textes((valeur as (...a: unknown[]) => unknown)("x", "y", "z"), sortie);
    } catch {
      // Fonction de mise en forme (date, montant) : elle ne porte aucune phrase.
    }
  } else if (Array.isArray(valeur)) valeur.forEach((v) => textes(v, sortie));
  else if (valeur && typeof valeur === "object" && !(valeur instanceof Date))
    Object.values(valeur).forEach((v) => textes(v, sortie));
}

async function tous(): Promise<string[]> {
  const sortie: string[] = [];
  for (const f of FICHIERS) {
    const exporte = (await import(path.join(DOSSIER, f))) as Record<string, unknown>;
    for (const [nom, valeur] of Object.entries(exporte)) {
      // Seuls les exports de textes (constantes en majuscules) ; les fonctions d'état sont testées ailleurs.
      if (/^[A-Z_0-9]+$/.test(nom)) textes(valeur, sortie);
    }
  }
  return sortie;
}

describe("textes du nouvel espace", () => {
  it("la lecture voit bien les textes", async () => {
    expect((await tous()).length).toBeGreaterThan(300);
  });

  it.each(INTERDITS_V10_TEXTES)("aucun texte ne porte %s", async (_nom, motif) => {
    expect((await tous()).filter((t) => motif.test(t))).toEqual([]);
  });

  it("aucun texte n'invite à annoncer un prix ni ne cite le seuil", async () => {
    expect((await tous()).filter((t) => INVITATIONS_AU_PRIX.some((m) => m.test(t)))).toEqual([]);
  });

  it("chaque interdit neuf sait rougir", () => {
    const fautifs = [
      "Proposez un Diagnostic IA.",
      "Un abonnement mensuel.",
      "Disponible outre-mer.",
      "Validez votre commission.",
      "Demandez votre virement.",
    ];
    for (const phrase of fautifs)
      expect(INTERDITS_V10_TEXTES.some(([, m]) => m.test(phrase))).toBe(true);
    expect(INVITATIONS_AU_PRIX[0]!.test("Annoncez le prix à votre client.")).toBe(true);
  });
});
