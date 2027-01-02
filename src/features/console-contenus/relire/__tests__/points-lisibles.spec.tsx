// « Points à vérifier » : une ligne par problème, deux groupes, exemple et phrases non examinées
// repliés, corrections à la main dans « Historique ». Affichage seulement.
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PointsEnDoute } from "../PointsEnDoute";
import { notesLisibles, pointsEnDoute, separerNotes, type PointEnDoute } from "../points-en-doute";
import { regrouper, sansCodes } from "../points-lisibles";
import { messageSousSeuil } from "@/server/content-gen/quality/reglages-boucle-defauts";

const ETIQUETTE = "Exemple type, non tiré d'un client réel.";
const EXEMPLE = `<!--apport:A--><p>${ETIQUETTE} Un devis de 123 €, une reprise de 77 €.</p><!--/apport-->`;
const base = { title: "Titre", bodyHtml: "<p>Texte neutre.</p>" };
const rendre = (sortie: unknown, contexte?: Parameters<typeof pointsEnDoute>[3]) =>
  renderToStaticMarkup(
    <PointsEnDoute points={pointsEnDoute("blog_from_title", sortie, null, contexte)} />,
  );
const compte = (t: string, m: string) => t.split(m).length - 1;

describe("liste lisible", () => {
  it("un même passage signalé trois fois : une seule ligne, le passage une seule fois", () => {
    const phrase = "Nous proposons une formation à 123 € HT.";
    const rendu = rendre({
      title: "T",
      bodyHtml: `<p>${phrase}</p>`,
      doctrineHardFaults: [
        { pattern: "prix-non-SSOT", reason: `champ « bodyText » : « ${phrase} »` },
      ],
      chaine: {
        corrections: [
          { probleme: `B03 : prix`, phrase },
          { probleme: `affirmation non confirmée : « ${phrase} »` },
        ],
      },
    });
    expect(compte(rendu, "Nous proposons une formation")).toBe(1);
    expect(compte(rendu, "<li")).toBe(1);
    expect(rendu).toContain("À corriger avant de publier");
  });

  it("aucun code interne dans les titres", () => {
    const rendu = rendre({
      ...base,
      chaine: {
        corrections: [
          { probleme: "B03 : correction_non_confirmee", phrase: "Une phrase." },
          { probleme: "encadré ax-encadre absent de la review-queue" },
        ],
      },
      barrieresRelecture: [
        {
          code: "fact-check-claude",
          libelle:
            "Fact-check par Claude : 1 affirmation(s) contredite(s), 0 non vérifiée(s) — article NON publié, relecture humaine",
          detail: { constats: [{ statut: "non-verifiee", affirmation: "90 % des PME." }] },
        },
      ],
    });
    for (const code of [
      "B03",
      "ax-encadre",
      "correction_non_confirmee",
      "Fact-check par Claude",
      "review-queue",
    ]) {
      expect(rendu).not.toContain(code);
    }
  });

  it("rien ne bloque : c'est dit, et le reste est sous « À lire »", () => {
    const rendu = rendre({ ...base, chaine: { corrections: [{ probleme: "lien_mort" }] } });
    expect(rendu).toContain("Rien ne bloque");
    expect(rendu).toContain("À lire");
    expect(rendu).not.toContain("À corriger avant de publier");
  });

  it("porte qualité qui retient : à corriger, avec le passage ; porte illisible : pas de « rien ne bloque »", () => {
    const retenu = rendre(base, {
      porte: {
        retenue: true,
        ids: ["B03"],
        message: "x",
        echecs: [{ id: "B03", raison: "Un prix écrit ne correspond à aucun tarif." }],
        prix: [{ phrase: "Notre offre à 123 € HT.", montants: ["123 €"] }],
      },
    });
    expect(retenu).toContain("À corriger avant de publier");
    expect(retenu).toContain("123 €");
    expect(retenu).not.toContain("B03");
    const illisible = rendre(
      { ...base, chaine: { corrections: [{ probleme: "lien_mort" }] } },
      { porte: { retenue: false, illisible: true } },
    );
    expect(illisible).not.toContain("Rien ne bloque");
    expect(illisible).toContain("n&#x27;a pas pu être lue");
  });

  it("exemple inventé : une seule ligne repliée avec le nombre de montants", () => {
    const sortie = {
      title: "T",
      bodyHtml: `<h2>Un cas</h2>${EXEMPLE}`.replace(/<!--[^>]*-->/g, ""),
      apportsMarques: [
        { type: "A", html: `<p>${ETIQUETTE} Un devis de 123 €, une reprise de 77 €.</p>` },
      ],
      chaine: {
        corrections: [
          { probleme: "chiffre_hors_dossier", phrase: "Un devis de 123 €, une reprise de 77 €." },
        ],
      },
    };
    const rendu = rendre(sortie);
    expect(rendu).toContain("<summary");
    expect(rendu).toContain("Chiffres de l&#x27;exemple inventé : 2 montants à vérifier");
    expect(rendu).not.toContain("sans rapport");
    expect(compte(rendu, "Un devis de 123")).toBe(1);
  });

  it("phrases non examinées : une ligne repliée avec leur nombre", () => {
    const rendu = rendre({
      ...base,
      chaine: {
        corrections: [
          { probleme: "phrase_non_examinee : « Première phrase. »" },
          { probleme: "phrase_non_examinee : « Seconde phrase. »" },
        ],
      },
    });
    expect(rendu).toContain("2 phrases que la vérification n&#x27;a pas examinées");
    expect(compte(rendu, "<details")).toBe(1);
    expect(compte(rendu, "Première phrase.")).toBe(1);
  });

  it("corrections à la main : dans « Historique », pas dans la note", () => {
    const brut = "[C44] à relire\n[correction à la main] a@b.fr : « ancien » remplacé par « neuf »";
    const { note, historique } = separerNotes(brut);
    expect(notesLisibles(note)).toBe("à relire");
    expect(historique).toEqual(["a@b.fr : « ancien » remplacé par « neuf »"]);
    const rendu = renderToStaticMarkup(
      <PointsEnDoute points={[]} notes="à relire" historique={historique} />,
    );
    expect(rendu).toContain("Historique");
    expect(rendu.indexOf("Historique")).toBeGreaterThan(rendu.indexOf("à relire"));
  });
});

describe("aucun bloquant ne disparaît", () => {
  const bloque = (phrase: string | null, motif: string): PointEnDoute => ({
    phrase,
    motif,
    groupe: "bloque",
  });

  it("un passage contenu dans un autre : les deux bloquants restent", () => {
    const points = [
      bloque("Forfait 200 € HT", "Prix"),
      bloque("Forfait 200 € HT et option 333 € HT", "Prix"),
    ];
    expect(regrouper(points)).toEqual(points);
  });

  it("un fait contredit ne masque ni un deuxième fait ni un autre refus", () => {
    const points = [
      bloque(null, "Fait contredit par la vérification"),
      bloque(null, "Sources externes insuffisantes pour ces faits"),
      bloque("90 % des PME.", "Fait contredit par la vérification"),
      bloque("Selon nous, 90 % des PME.", "Fait contredit par la vérification"),
    ];
    expect(regrouper(points)).toEqual(points);
  });

  it("même phrase, autre motif : deux lignes ; doublon exact : une seule", () => {
    const a = bloque("Une phrase.", "Prix");
    const b = bloque("Une phrase.", "Certification");
    expect(regrouper([a, b, a])).toEqual([a, b]);
  });
});

describe("textes courts", () => {
  it("le message de note n'affiche pas « (, motif écrit) »", () => {
    const t = sansCodes(messageSousSeuil(50, 70));
    expect(t).toContain("(motif écrit)");
    expect(sansCodes("Seule (super_admin) peut.")).toBe("Seule peut.");
  });

  it("« À lire » rogné à 30 points : le reste est compté", () => {
    const points = Array.from({ length: 33 }, (_, i): PointEnDoute => ({
      phrase: `Phrase numéro ${i}.`,
      motif: "Lien mort",
    }));
    const r = regrouper(points);
    expect(r).toHaveLength(30);
    expect(r.at(-1)).toEqual({ phrase: null, motif: "et 4 autres points", groupe: "lire" });
  });
});
