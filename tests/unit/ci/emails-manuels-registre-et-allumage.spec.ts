/**
 * E-mails écrits à la main (lot F10) : la fiche RGPD et AGENTS.md nomment les trois variables, l'ordre
 * d'allumage et la règle de retour arrière ; la ligne du registre passe par le schéma d'import RÉEL.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { verifierCodes } from "@/features/conformite-rgpd/base";
import { lireRegistreJson } from "@/features/conformite-rgpd/schema";

const FICHE = "docs/rgpd/emails-manuels-console.md";
const fiche = readFileSync(FICHE, "utf8");
const agents = readFileSync("AGENTS.md", "utf8");

/** Le texte d'un titre jusqu'au prochain titre de même niveau ou plus haut. */
function section(source: string, titre: RegExp): string {
  const lignes = source.split("\n");
  const debut = lignes.findIndex((l) => /^#+ /.test(l) && titre.test(l));
  if (debut === -1) return "";
  const niveau = /^#+/.exec(lignes[debut]!)![0].length;
  const suite = lignes.slice(debut + 1);
  const fin = suite.findIndex((l) => (/^(#+) /.exec(l)?.[1]?.length ?? 99) <= niveau);
  return suite.slice(0, fin === -1 ? undefined : fin).join("\n");
}

const etapes = (texte: string): string[] =>
  texte.split("\n").flatMap((l) => {
    const m = /^(\d+)\. (.+)$/.exec(l);
    return m ? [`${m[1]}|${m[2]}`] : [];
  });

const sectionAgents = section(agents, /E-mails écrits à la main \(`email-manuel`\)/);
const DOCUMENTS = [
  ["la fiche RGPD", fiche, section(fiche, /^#+ Ordre d'allumage$/)],
  ["AGENTS.md", sectionAgents, sectionAgents],
] as const;

const VARIABLES = [
  "EMAIL_MANUEL_ACTIF",
  "EMAIL_MANUEL_NOM_EXPEDITEUR",
  "EMAIL_MANUEL_SIGNATURE",
] as const;

/** Ce que chaque étape doit dire, dans l'ordre. */
const ORDRE: ReadonlyArray<readonly RegExp[]> = [
  [/Accord \*\*écrit\*\* du fondateur/],
  [/Lots 1 à 6/, /site \*\*et\*\*/, /worker/, /migration/i],
  [/`emails-manuels-console` importée/, /`OPPOSITION_JETON_SECRET`/, /`OPPOSITION_JETON_V2`/],
  [/`EMAIL_MANUEL_NOM_EXPEDITEUR`/, /`EMAIL_MANUEL_SIGNATURE`/, /site/],
  [/`EMAIL_MANUEL_ACTIF=true` sur le worker,? \**puis/, /site/],
  [/Essai depuis une fiche de test/],
  [/lien d'opposition/, /refusé/],
  [/48 h/, /`en_file`/, /30 min/],
];

describe.each(DOCUMENTS)("%s : allumage des e-mails écrits à la main", (_nom, texte, ordre) => {
  it.each(VARIABLES)("nomme %s", (variable) => {
    expect(texte).toMatch(new RegExp(`\`${variable}[\`=]`));
  });

  it("donne les huit étapes, dans l'ordre", () => {
    const lues = etapes(ordre);
    expect(lues.map((e) => Number(e.split("|")[0]))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    ORDRE.forEach((motifs, i) => {
      for (const motif of motifs) expect(lues[i], `étape ${i + 1}`).toMatch(motif);
    });
  });

  it("dit ce qui doit être vrai avant : migration et règle des 23 h", () => {
    expect(texte).toContain("20261226100000_emails_manuels_projet_origine");
    expect(texte).toMatch(/règle des 23 h du worker/i);
  });

  it("dit comment arrêter : le site puis le worker", () => {
    expect(texte).toMatch(/[Rr]etirer `EMAIL_MANUEL_ACTIF` du site,? puis du worker/);
  });

  it("interdit le retour arrière du worker, et fait éteindre avant de vider la file", () => {
    const debut = texte.search(/Jamais de retour arrière du worker/);
    expect(debut).toBeGreaterThan(-1);
    const regle = texte.slice(debut);
    const eteindre = regle.search(/[ÉEée]teindre/);
    const vider = regle.indexOf("`email-manuel-*`");
    expect(eteindre).toBeGreaterThan(-1);
    expect(vider).toBeGreaterThan(eteindre);
  });
});

describe("les variables documentées sont celles que le code lit", () => {
  const env = readFileSync("src/env.ts", "utf8");
  it.each(VARIABLES)("%s est déclarée", (variable) => {
    expect(env).toMatch(new RegExp(`^\\s+${variable}: z\\.`, "m"));
  });
});

describe("fiche RGPD : ce qu'elle doit affirmer", () => {
  it.each([
    ["opposition stricte", /\*\*Opposition : stricte\.\*\*/],
    ["aucune suppression automatique", /\*\*Rien n'est supprimé automatiquement\.\*\*/],
    ["l'effacement neutralise", /\*\*Effacement : il neutralise, il ne supprime pas\.\*\*/],
    ["ne jamais importer la ligne seule", /Ne jamais importer cette ligne seule/],
  ])("%s", (_nom, motif) => {
    expect(fiche).toMatch(motif);
  });

  it("chaque fichier cité existe", () => {
    const cites = [...fiche.matchAll(/`((?:src|docs|prisma)\/[^`\s]+\.[a-z]+)`/g)].map(
      (m) => m[1]!,
    );
    expect(cites.length).toBeGreaterThan(20);
    for (const chemin of new Set(cites)) {
      expect(() => readFileSync(chemin), chemin).not.toThrow();
    }
  });
});

describe("ligne du registre : acceptée par le schéma d'import réel", () => {
  const blocs = [...fiche.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => m[1]!);
  const ligne = JSON.parse(blocs[0] ?? "{}") as Record<string, unknown>;

  it("une seule ligne, acceptée dans un registre, sans champ perdu", () => {
    expect(blocs).toHaveLength(1);
    const lu = lireRegistreJson(JSON.stringify({ traitements: [ligne] }));
    if (!lu.ok) throw new Error(lu.erreur);
    expect(verifierCodes(lu.registre)).toBeNull();
    // Un champ mal nommé serait ignoré en silence par le schéma : tout doit ressortir tel quel.
    expect(lu.registre.traitements[0]).toEqual({ ...ligne, ecarts: [] });
    expect(ligne["id"]).toBe("emails-manuels-console");
  });

  it("tous les champs de l'article 30 sont remplis", () => {
    for (const champ of [
      "nom",
      "personnes",
      "donnees",
      "finalite",
      "baseLegale",
      "conservationAnnoncee",
      "conservationReelle",
      "destinataires",
      "securite",
      "droits",
    ]) {
      expect((ligne[champ] as string | unknown[] | undefined)?.length ?? 0, champ).toBeGreaterThan(
        0,
      );
    }
  });

  it("importée seule, elle est refusée (un import partiel archiverait les autres activités)", () => {
    expect(lireRegistreJson(blocs[0] ?? "").ok).toBe(false);
  });
});
