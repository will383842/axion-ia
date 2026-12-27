/**
 * Textes de la fiche `/fr/equipe/williams` : ce qui est interdit, ce qui est obligatoire.
 * Le test lit le contenu tel qu'il est rendu (adaptateur), pas les constantes une à une.
 */
import { describe, expect, it } from "vitest";
import { HUB_TRAVAIL_ETAPES } from "@/content/equipe/hub";
import { WILLIAMS_DOCTRINE } from "@/content/equipe/williams";
import { ficheDepuisWilliams } from "@/lib/equipe";
import { ficheFondateurPourGabarit } from "@/lib/equipe/fondateur/fiche-fondateur";
import { CONDITION_GARANTIE, GARANTIE_PHRASE } from "@/content/journee-ia-commun";

function texteComplet(financementPublic = false): string {
  const { fiche, contenu } = ficheDepuisWilliams({ financementPublic });
  return JSON.stringify({ fiche, contenu });
}

describe("fiche Williams — vocabulaire interdit", () => {
  const INTERDITS: ReadonlyArray<[RegExp, string]> = [
    [/Grenoble/i, "Grenoble"],
    [/freelance|indépendant/i, "freelance / indépendant"],
    [/\bagence\b(?!\s+immobili)/i, "agence"],
    [/restructuration/i, "restructuration"],
    [/grandes?\s+écoles?/i, "grandes écoles"],
    [/top\s*1\s*%|CAC\s*40/i, "formulations interdites"],
    [/€|\$/, "symbole monétaire"],
    [/\btarifs?\b|\bprix\b(?!\s+HT de la journée)/i, "prix / tarif"],
    [/\bcommission/i, "commission"],
    [/frais de déplacement/i, "frais de déplacement"],
    [/garantit|garantissons|garantie de résultat|aucun gain garanti/i, "promesse de résultat"],
    [/propriétaire|code source|cédés?\b|no-code|lock-in/i, "propriété du code"],
    [/formations? animées? par lui/i, "formations animées par lui-même"],
    [
      /(?<!moins de |à )\b\d+\s*(collaborateurs|salariés|personnes dirigées)/i,
      "nombre de collaborateurs",
    ],
    [/\bbleu\b/i, "bleu"],
  ];

  it.each(INTERDITS)("aucun %s", (motif, nom) => {
    // La garantie de la Journée IA est citée mot pour mot : elle est la seule à parler de « prix HT ».
    const texte = texteComplet(true).replace(GARANTIE_PHRASE, "").replace(CONDITION_GARANTIE, "");
    expect(texte, nom).not.toMatch(motif);
  });

  it("la méthode est « Repérer, Mettre en place, Faire durer », jamais une ancienne", () => {
    const texte = texteComplet();
    expect(texte).toContain("Repérer, Mettre en place, Faire durer");
    expect(texte).not.toMatch(/Chiffrer, Essayer, Trancher/i);
    expect(texte).not.toMatch(/Cadrer|Prouver|Déployer|Transmettre/);
  });

  it("la cible est « TPE et PME », jamais « PME et TPE » ni « TPE/PME »", () => {
    const texte = texteComplet();
    expect(texte).toContain("TPE et PME");
    expect(texte).not.toMatch(/PME et (les )?TPE|TPE\s?\/\s?PME/);
  });

  it("« entreprise française » est employé aux trois endroits clés : réponse de tête, fiche, FAQ 1", () => {
    const { fiche, contenu } = ficheDepuisWilliams();
    expect(fiche.reponseQui).toMatch(/entreprise française/);
    expect(contenu.identite.find((l) => l.terme === "Entreprise")?.valeur).toMatch(
      /entreprise française/,
    );
    expect(contenu.faq[0]?.answer).toMatch(/entreprise française/);
  });

  it("aucune ville, aucun point sur la carte", () => {
    const { fiche } = ficheDepuisWilliams();
    expect(fiche.ville).toBeUndefined();
    expect(fiche.departement).toBeUndefined();
    expect(fiche.afficherSurCarte).toBe(false);
  });
});

describe("fiche Williams — contenu v4", () => {
  const { contenu } = ficheDepuisWilliams();

  it("titre SEO court (version de main), meta description de 155 au plus", () => {
    expect(contenu.titreSeo).toBe("Williams Jullin : parcours et contact · Axion-IA.com");
    expect(contenu.titreSeo.length).toBeLessThanOrEqual(60);
    expect(contenu.metaDescription.length).toBeGreaterThanOrEqual(120);
    expect(contenu.metaDescription.length).toBeLessThanOrEqual(155);
    expect(contenu.metaDescription).toMatch(/^Williams Jullin, fondateur d’Axion-IA\.com/);
  });

  it("le rapport sans délai, la garantie et sa condition sont injectés, jamais retapés", () => {
    const j = JSON.stringify(contenu.porteEntree);
    expect(j).toContain(JSON.stringify(GARANTIE_PHRASE).slice(1, -1));
    expect(j).toContain(JSON.stringify(CONDITION_GARANTIE).slice(1, -1));
    expect(j).toContain("Rapport complet, remis après la journée.");
    expect(j).not.toMatch(/jours ouvrés/);
    expect(contenu.porteEntree?.points.map((p) => p.titre)).toContain(
      "Ensuite : vous avez vos chiffres.",
    );
  });

  it("le coaching ne renvoie pas vers la page des formats et tarifs", () => {
    const hrefs = contenu.services?.items.flatMap((s) => s.liens.map((l) => l.href)) ?? [];
    expect(hrefs).not.toContain("/interventions/individuel");
  });

  it("le premier échange n'annonce aucune durée (décision du 10/12)", () => {
    expect(JSON.stringify(contenu)).not.toMatch(/45 ?min/);
  });

  it("plus de trente ans de direction, sans nombre de collaborateurs", () => {
    expect(JSON.stringify(contenu.parcours)).toMatch(/plus de trente ans/i);
    expect(JSON.stringify(contenu.parcours)).toMatch(/plusieurs entités/);
  });

  it("cinq citations de terrain, dix questions sans financement", () => {
    expect(contenu.citations?.items).toHaveLength(5);
    expect(contenu.faq).toHaveLength(10);
  });

  it("la date visible est la date de révision", () => {
    expect(contenu.dateMiseAJour).toBe("2026-11-28T00:00:00.000Z");
  });
});

const nbMots = (t: string): number => t.trim().split(/\s+/).length;

describe("fiche Williams — réponses directes de section", () => {
  const { contenu } = ficheDepuisWilliams();
  const entetes = Object.entries(contenu.entetes ?? {});

  it("une réponse par section, H2 en question", () => {
    expect(entetes.length).toBeGreaterThanOrEqual(10);
    for (const [id, e] of entetes) {
      // Le H2 de la FAQ est un intitulé (« Questions fréquentes sur … »), pas une question.
      if (id !== "faq") expect(e.question, id).toMatch(/\?$/);
    }
  });

  it("chaque réponse compte de 40 à 60 mots", () => {
    for (const [id, e] of entetes) {
      expect(nbMots(e.reponse ?? ""), id).toBeGreaterThanOrEqual(40);
      expect(nbMots(e.reponse ?? ""), id).toBeLessThanOrEqual(60);
    }
  });

  it("la réponse « Qui est Williams Jullin ? » de la FAQ diffère du bloc « En bref » (40 à 60 mots)", () => {
    const faq = contenu.faq[0];
    expect(faq?.question).toBe("Qui est Williams Jullin ?");
    expect(faq?.answer).not.toBe(contenu.entetes?.["en-bref"]?.reponse);
    expect(nbMots(faq?.answer ?? "")).toBeGreaterThanOrEqual(40);
    expect(nbMots(faq?.answer ?? "")).toBeLessThanOrEqual(60);
    expect(faq?.answer).not.toMatch(/Grenoble/);
  });

  it("aucune question de la FAQ n'est aussi un H2 de section avec une autre réponse", () => {
    const h2 = new Map(entetes.map(([, e]) => [e.question, e.reponse]));
    for (const q of contenu.faq) {
      if (h2.has(q.question)) expect(q.answer).toBe(h2.get(q.question));
    }
  });
});

describe("fiche Williams — bloc « Vous êtes… »", () => {
  const { contenu } = ficheDepuisWilliams();
  const vous = { tailles: contenu.vousEtes ?? [], metiers: contenu.vousEtesMetiers ?? [] };

  it("3 cartes par taille et 6 à 8 par métier", () => {
    expect(vous?.tailles).toHaveLength(3);
    expect(vous?.metiers.length).toBeGreaterThanOrEqual(6);
    expect(vous?.metiers.length).toBeLessThanOrEqual(8);
  });

  it("aucun champ vide, clés uniques", () => {
    const cartes = [...(vous?.tailles ?? []), ...(vous?.metiers ?? [])];
    for (const c of cartes) {
      for (const [champ, valeur] of Object.entries(c)) {
        expect(valeur.trim().length, `${c.cle}.${champ}`).toBeGreaterThan(0);
      }
    }
    expect(new Set(cartes.map((c) => c.cle)).size).toBe(cartes.length);
  });

  it("chaque temps tient en une phrase, sans chiffre inventé", () => {
    const cartes = [...(vous?.tailles ?? []), ...(vous?.metiers ?? [])];
    for (const c of cartes) {
      for (const t of [c.cout, c.action, c.gain]) {
        expect(t, c.cle).not.toMatch(/\d/);
        expect(t.match(/[.!?](\s|$)/g)?.length, `${c.cle} : ${t}`).toBe(1);
      }
    }
  });

  it("aucun « % », « € » ni « Grenoble » dans les nouveaux blocs", () => {
    const texte = JSON.stringify([contenu.vousEtes, contenu.presence, contenu.pourQui]);
    expect(texte).not.toMatch(/%|€|Grenoble|freelance|garantit/i);
  });
});

describe("fiche Williams — bloc « Partout en France »", () => {
  const bloc = ficheDepuisWilliams().contenu.presence;

  it("H2 en question et réponse de 40 à 60 mots", () => {
    expect(bloc?.question).toBe("Williams Jullin intervient-il dans ma ville ?");
    expect(nbMots(bloc?.reponse ?? "")).toBeGreaterThanOrEqual(40);
    expect(nbMots(bloc?.reponse ?? "")).toBeLessThanOrEqual(60);
  });

  it("n'annonce ni bureau ni agence", () => {
    expect(bloc?.reponse).not.toMatch(/bureau|agence|notre siège/i);
    expect(bloc?.reponse).toMatch(/partout en France/);
  });
});

/** Toutes les chaînes de texte d'une valeur, à toute profondeur. */
function chaines(valeur: unknown): string[] {
  if (typeof valeur === "string") return [valeur];
  if (valeur && typeof valeur === "object") return Object.values(valeur).flatMap(chaines);
  return [];
}

describe("ancienne démarche, même conjuguée", () => {
  // Le trio « mesurer / chiffrer », « essayer / tester », « trancher / installer ».
  const TRIO = [/\b(chiffr|mesur)/i, /\b(essa[iy]|test(?!a))/i, /\b(tranch|install)/i];
  const ancienne = (phrase: string) => TRIO.every((motif) => motif.test(phrase));

  it("aucune phrase de la fiche, doctrine comprise, ne la reprend", () => {
    const fautives = [false, true]
      .flatMap((financementPublic) => [
        ...chaines(ficheDepuisWilliams({ financementPublic })),
        WILLIAMS_DOCTRINE,
      ])
      .flatMap((texte) => texte.split(/(?<=[.!?])\s+/))
      .filter(ancienne);
    expect([...new Set(fautives)]).toEqual([]);
  });
});

describe("méthode : les trois titres", () => {
  const TITRES = ["Repérer", "Mettre en place", "Faire durer"];

  it("hub", () => {
    expect(HUB_TRAVAIL_ETAPES.map((e) => e.titre)).toEqual(TITRES);
  });

  it("fiche du fondateur", () => {
    const { contenu } = ficheFondateurPourGabarit({
      contenu: {} as Parameters<typeof ficheFondateurPourGabarit>[0]["contenu"],
      faq: [],
      dateModified: "2026-12-25T00:00:00.000Z",
    });
    expect(contenu.methode?.etapes.map((e) => e.titre)).toEqual(TITRES);
  });
});
