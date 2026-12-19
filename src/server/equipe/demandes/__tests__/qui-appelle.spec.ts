/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import { A_VERIFIER, ligneQuiAppelle, nomPourTexte, type IssueQuiAppelle } from "../qui-appelle";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date de test illisible : ${local}`);
  return d;
};

// Décembre 2026 : ven 18, sam 19, dim 20, lun 21, jeu 24, ven 25 (férié), lun 28.
const collab = (limite: string, prenom = "Dominique"): IssueQuiAppelle => ({
  cas: "collaborateur",
  prenom,
  limite: paris(limite),
});

describe("qui appelle : le collaborateur a la main", () => {
  it("jusqu'à l'heure limite du jour même", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T18:00"), paris("2026-12-18T10:00"))).toBe(
      "👤 Qui appelle : Dominique, jusqu'à 18 h aujourd'hui. Ne pas appeler avant.",
    );
  });
  it("jusqu'à demain, avec le jour de la semaine calculé", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T11:00"), paris("2026-12-17T17:00"))).toBe(
      "👤 Qui appelle : Dominique, jusqu'à demain (vendredi) 11 h. Ne pas appeler avant.",
    );
    expect(ligneQuiAppelle(collab("2026-12-22T11:00"), paris("2026-12-21T17:00"))).toContain(
      "demain (mardi) 11 h",
    );
  });
  it("au-delà de demain : jour et date", () => {
    expect(ligneQuiAppelle(collab("2026-12-21T11:00"), paris("2026-12-18T17:00"))).toBe(
      "👤 Qui appelle : Dominique, jusqu'à lundi 21/12 11 h. Ne pas appeler avant.",
    );
  });
  it("écrit les minutes quand il y en a", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T11:30"), paris("2026-12-18T10:00"))).toContain(
      "11 h 30 aujourd'hui",
    );
  });
  it("heure limite déjà passée, ou pile atteinte : jamais « ne pas appeler »", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T18:00"), paris("2026-12-18T18:00"))).toBe(A_VERIFIER);
    expect(ligneQuiAppelle(collab("2026-12-18T18:00"), paris("2026-12-18T18:01"))).toBe(A_VERIFIER);
  });
  it("une minute avant l'heure limite : toujours « ne pas appeler avant »", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T18:00"), paris("2026-12-18T17:59"))).toContain(
      "Ne pas appeler avant.",
    );
  });
  it("prénom vide ou date illisible : à vérifier", () => {
    expect(ligneQuiAppelle(collab("2026-12-18T18:00", "  \n "), paris("2026-12-18T10:00"))).toBe(
      A_VERIFIER,
    );
    expect(
      ligneQuiAppelle(
        { cas: "collaborateur", prenom: "Dominique", limite: new Date("x") },
        paris("2026-12-18T10:00"),
      ),
    ).toBe(A_VERIFIER);
  });
});

describe("qui appelle : Axion-IA.com, offres en pause", () => {
  const pause: IssueQuiAppelle = { cas: "axion_pause", prenom: "Dominique" };
  const ligne = (local: string) => ligneQuiAppelle(pause, paris(local));

  it("tout de suite pendant les heures d'ouverture (9 h inclus, 19 h exclu)", () => {
    const attendu = "👤 Qui appelle : Axion-IA.com, tout de suite (Dominique : offres en pause).";
    expect(ligne("2026-12-18T09:00")).toBe(attendu);
    expect(ligne("2026-12-18T11:59")).toBe(attendu);
    expect(ligne("2026-12-18T12:00")).toBe(attendu);
    expect(ligne("2026-12-18T18:59")).toBe(attendu);
  });
  it("8 h 59 : à partir de 9 h le jour même", () => {
    expect(ligne("2026-12-18T08:59")).toBe(
      "👤 Qui appelle : Axion-IA.com, à partir de 9 h (Dominique : offres en pause).",
    );
  });
  it("19 h : demain si demain est ouvré, sinon le prochain jour ouvré", () => {
    expect(ligne("2026-12-17T19:00")).toContain("à partir de demain (vendredi) 9 h");
    expect(ligne("2026-12-18T19:00")).toBe(
      "👤 Qui appelle : Axion-IA.com, à partir de lundi 21/12 9 h (Dominique : offres en pause).",
    );
  });
  it("samedi et dimanche : lundi", () => {
    expect(ligne("2026-12-19T10:00")).toContain("à partir de lundi 21/12 9 h");
    expect(ligne("2026-12-20T10:00")).toContain("à partir de demain (lundi) 9 h");
  });
  it("lundi 8 h : à partir de 9 h le jour même", () => {
    expect(ligne("2026-12-21T08:00")).toContain("à partir de 9 h (");
  });
  it("jour férié : jour ouvré suivant", () => {
    expect(ligne("2026-12-25T10:00")).toContain("à partir de lundi 28/12 9 h");
  });
  it("24/12 : ouvert jusqu'à 11 h 59, fermé dès midi", () => {
    expect(ligne("2026-12-24T11:59")).toContain("tout de suite");
    expect(ligne("2026-12-24T12:00")).toContain("à partir de lundi 28/12 9 h");
  });
  it("sans prénom : motif sans nom", () => {
    expect(ligneQuiAppelle({ cas: "axion_pause" }, paris("2026-12-18T10:00"))).toBe(
      "👤 Qui appelle : Axion-IA.com, tout de suite (offres en pause).",
    );
  });
});

describe("qui appelle : entreprise déjà suivie", () => {
  it("ne nomme jamais l'autre collaborateur", () => {
    const l = ligneQuiAppelle(
      { cas: "axion_deja_suivie", prenom: "Camille", nom: "Autre" } as unknown as IssueQuiAppelle,
      paris("2026-12-18T10:00"),
    );
    expect(l).toBe(
      "👤 Qui appelle : Axion-IA.com (l'entreprise est déjà suivie par un autre collaborateur).",
    );
    expect(l).not.toContain("Camille");
  });
});

describe("qui appelle : régime éteint, échec, issue inconnue", () => {
  const maintenant = paris("2026-12-18T10:00");
  it("éteint : rien", () => {
    expect(ligneQuiAppelle({ cas: "eteint" }, maintenant)).toBeNull();
  });
  it("échec, inconnue, absente, mal formée : à vérifier, jamais « ne pas appeler »", () => {
    const cas: unknown[] = [
      { cas: "echec" },
      { cas: "inventee" },
      {},
      null,
      undefined,
      "texte",
      42,
    ];
    for (const c of cas) {
      const l = ligneQuiAppelle(c as IssueQuiAppelle, maintenant);
      expect(l).toBe(A_VERIFIER);
      expect(l).not.toContain("Ne pas appeler");
    }
  });
  it("horloge invalide : à vérifier", () => {
    expect(ligneQuiAppelle({ cas: "axion_deja_suivie" }, new Date("x"))).toBe(A_VERIFIER);
  });
});

describe("noms longs ou piégés", () => {
  it("retours à la ligne, invisibles, sens d'écriture et liens retirés", () => {
    const n = nomPourTexte("Domi\nnique\u202E\u200B  http://evil.example/x?a=1 fin\t");
    expect(n).toBe("Domi nique fin");
    expect(n).not.toMatch(/[\n\t\u202E\u200B]|http/);
  });
  it("garde les caractères spéciaux tels quels (texte brut, pas de MarkdownV2)", () => {
    expect(nomPourTexte("O'Brien_*[x](y)")).toBe("O'Brien_*[x](y)");
  });
  it("plafonne à 40 caractères, sans couper un emoji", () => {
    const n = nomPourTexte("😀".repeat(100));
    expect(Array.from(n)).toHaveLength(40);
    expect(n.endsWith("…")).toBe(true);
    expect(nomPourTexte("a".repeat(100))).toHaveLength(40);
  });
  it("non-chaîne : vide", () => {
    expect(nomPourTexte(null)).toBe("");
    expect(nomPourTexte(12)).toBe("");
  });
  it("dans la phrase : une seule ligne, nom plafonné", () => {
    const l = ligneQuiAppelle(
      collab("2026-12-18T18:00", `Dom\n${"x".repeat(200)}\nHTTPS://piege.example`),
      paris("2026-12-18T10:00"),
    );
    expect(l).not.toContain("\n");
    expect(l).not.toMatch(/https?:/i);
    expect(l!.length).toBeLessThan(140);
  });
  it("prénom entièrement piégé : à vérifier", () => {
    expect(
      ligneQuiAppelle(collab("2026-12-18T18:00", "\u202E\n\u200B"), paris("2026-12-18T10:00")),
    ).toBe(A_VERIFIER);
  });
});
