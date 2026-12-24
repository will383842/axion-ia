/**
 * @vitest-environment node
 */
// RED-4h : bloc « Examen avant mise en ligne » de la console (lecture). Rendu serveur, onze états.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/examen", () => ({
  relancerExamenAction: async () => {},
  retenirEtPublierAction: async () => {},
}));

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { PHRASES_RAISONS } from "@/server/equipe/examen/libelles";
import { ExamenPage } from "../ExamenPage";
import {
  etatExamen,
  nomSection,
  raisonsAffichees,
  type EtatExamen,
  type ExamenLu,
} from "../examen-donnees";

const T0 = new Date("2026-12-07T10:00:00Z");
const examen = (o: Partial<ExamenLu> = {}): ExamenLu => ({
  id: "22222222-2222-4222-8222-222222222222",
  etat: "termine",
  verdict: "prete",
  motif: null,
  tours: 2,
  reprises: 1,
  coutUsd: 0.4,
  creeLe: new Date("2026-12-07T09:50:00Z"),
  termineLe: new Date("2026-12-07T09:54:00Z"),
  empreinteDossier: "aaa",
  codesGardes: null,
  raisons: null,
  propositions: null,
  precisionArbitre: null,
  ...o,
});
const entree = (o: Partial<Parameters<typeof etatExamen>[0]> = {}) => ({
  interrupteurActif: true,
  examen: examen(),
  empreinteActuelle: "aaa",
  maintenant: T0,
  ...o,
});

const rendre = (
  etat: EtatExamen,
  x: ExamenLu | null,
  p: Partial<Parameters<typeof ExamenPage>[0]> = {},
) =>
  renderToStaticMarkup(
    <ExamenPage
      memberId="11111111-1111-4111-8111-111111111111"
      retour="/c/a-valider"
      etat={etat}
      examen={x}
      raisons={x ? raisonsAffichees(x, "Camille") : []}
      {...p}
    />,
  );
const texte = (h: string) =>
  h
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

describe("etatExamen", () => {
  it("éteint, aucun, en cours, interrompu", () => {
    expect(etatExamen(entree({ interrupteurActif: false }))).toBe("eteint");
    expect(etatExamen(entree({ examen: null }))).toBe("aucun");
    const attente = (min: number) =>
      examen({ etat: "en_cours", verdict: null, creeLe: new Date(T0.getTime() - min * 60000) });
    expect(etatExamen(entree({ examen: attente(3) }))).toBe("en_cours");
    expect(etatExamen(entree({ examen: attente(16) }))).toBe("interrompu");
  });
  it("verdicts", () => {
    expect(etatExamen(entree())).toBe("prete");
    expect(etatExamen(entree({ examen: examen({ propositions: ["p1"] }) }))).toBe(
      "prete_retravaillee",
    );
    expect(etatExamen(entree({ examen: examen({ verdict: "a_refaire" }) }))).toBe("a_refaire");
    expect(etatExamen(entree({ examen: examen({ verdict: "bloquee" }) }))).toBe("bloquee");
    expect(etatExamen(entree({ examen: examen({ verdict: "non_rendu" }) }))).toBe("non_rendu");
  });
  it("périmé quand l'empreinte a changé, sauf bloquée et non rendu", () => {
    expect(etatExamen(entree({ empreinteActuelle: "bbb" }))).toBe("perime");
    expect(
      etatExamen(entree({ empreinteActuelle: "bbb", examen: examen({ verdict: "a_refaire" }) })),
    ).toBe("perime");
    expect(
      etatExamen(entree({ empreinteActuelle: "bbb", examen: examen({ verdict: "bloquee" }) })),
    ).toBe("bloquee");
  });
});

describe("ExamenPage : phrases mot pour mot", () => {
  it("titre et ligne éteinte", () => {
    const t = texte(rendre("eteint", null));
    expect(t).toContain("Examen avant mise en ligne");
    expect(t).toContain("Éteint. La page se met en ligne comme d'habitude.");
    expect(rendre("eteint", null)).not.toContain("<button");
  });
  it("en cours : rechargement sans JavaScript", () => {
    const h = rendre("en_cours", examen({ etat: "en_cours", verdict: null }));
    expect(texte(h)).toContain("Examen en cours…");
    expect(h).toContain('http-equiv="refresh"');
    expect(h).toContain('content="10"');
    expect(h).not.toContain("Relancer l&#x27;examen");
  });
  it("interrompu", () => {
    const t = texte(rendre("interrompu", examen({ etat: "en_cours", verdict: null })));
    expect(t).toContain("Examen interrompu. Vous pouvez le relancer.");
  });
  it("prête", () => {
    const h = rendre("prete", examen());
    expect(texte(h)).toContain("Prête");
    expect(texte(h)).toContain("La page est prête. Vous pouvez la mettre en ligne.");
  });
  it("prête avec textes retravaillés", () => {
    const h = rendre("prete_retravaillee", examen({ propositions: ["a", "b"] }));
    expect(texte(h)).toContain(
      "La page est prête, avec 2 textes retravaillés par la relecture automatique.",
    );
    expect(h).toContain('href="#textes-de-la-page"');
    expect(texte(h)).toContain("Voir les textes retravaillés");
    expect(texte(rendre("prete_retravaillee", examen({ propositions: ["a"] })))).toContain(
      "avec 1 texte retravaillé par la relecture automatique.",
    );
  });
  it("à refaire, avec les raisons", () => {
    const x = examen({
      verdict: "a_refaire",
      raisons: [{ section: "presentation", code: "seo_paragraphe_long", gravite: "majeure" }],
    });
    const t = texte(rendre("a_refaire", x));
    expect(t).toContain("À refaire");
    expect(t).toContain(
      "La relecture automatique conseille de reprendre la page avant de la mettre en ligne.",
    );
    expect(t).toContain("Qui est Camille ? : un paragraphe dépasse 40 mots (charte).");
    expect(t).toContain("Conseils de relecture : ils n'empêchent pas la mise en ligne.");
  });
  it("photo à valider : phrase exacte, pas « consentement à l'image »", () => {
    const x = examen({ verdict: "bloquee", codesGardes: ["photo_a_valider"] });
    const t = texte(rendre("bloquee", x));
    expect(t).toContain(
      "La photo n'est pas encore validée : « Valider et mettre en ligne » la valide en même temps.",
    );
    expect(t).not.toContain("consentement à l'image");
  });
  it("raison de section : le titre est résolu, repli « Une section »", () => {
    const x = examen({
      raisons: [
        { code: "seo_sujet_flou", section: "secteur_1_phrase", gravite: "majeur" },
        { code: "seo_repetition", section: "zzz", gravite: "majeur" },
      ],
    });
    const p = raisonsAffichees(x, "Camille").map((r) => r.phrase);
    expect(p[0]).toMatch(/^Des exemples de secteurs que Camille connaît : /);
    expect(p[1]).toMatch(/^Une section : /);
  });
  it("bloquée : raisons de l'étage 0 dites comme des conseils, aucun forçage", () => {
    const x = examen({ verdict: "bloquee", codesGardes: ["siren", "consentement_image"] });
    const h = rendre("bloquee", x);
    const t = texte(h);
    expect(t).toContain("À vérifier");
    expect(t).toContain("La relecture automatique signale :");
    expect(t).toContain("Un numéro SIREN ou SIRET apparaît dans la page.");
    expect(t).toContain("Le consentement à l'image n'est pas enregistré.");
    expect(h).not.toContain("Publier quand même");
  });
  it("non rendu, motifs en mots", () => {
    const cas: Array<[string, string]> = [
      ["plafond_page", "plafond du mois atteint pour cette page"],
      ["plafond_mois", "plafond du mois atteint"],
      ["refus", "service indisponible"],
      ["http_500", "service indisponible"],
      ["delai", "service indisponible"],
      ["cles_epuisees", "service indisponible"],
      ["reponse_illisible", "réponse refusée par le contrôle"],
    ];
    for (const [motif, mots] of cas) {
      const t = texte(rendre("non_rendu", examen({ verdict: "non_rendu", motif })));
      expect(t).toContain(`Examen non rendu : ${mots}.`);
    }
  });
  it("non rendu : dit quoi faire, sans jargon", () => {
    const relance =
      "Cliquez sur « Relancer l'examen ». Si cela échoue encore, prévenez le dirigeant.";
    const file = texte(
      rendre("non_rendu", examen({ verdict: "non_rendu", motif: "file_absente" })),
    );
    expect(file).toContain("Examen non rendu : la relecture n'a pas pu démarrer. " + relance);
    expect(file).not.toContain("tâche non lancée");
    const plafond = texte(
      rendre("non_rendu", examen({ verdict: "non_rendu", motif: "plafond_mois" })),
    );
    expect(plafond).toContain(
      "Examen non rendu : plafond du mois atteint. Relancer maintenant ne changera rien : prévenez le dirigeant.",
    );
  });
  it("non rendu sous plafond : une seule consigne, jamais deux contraires", () => {
    for (const motif of ["plafond_page", "plafond_mois"]) {
      const t = texte(rendre("non_rendu", examen({ verdict: "non_rendu", motif })));
      expect(t).toContain("Relancer maintenant ne changera rien : prévenez le dirigeant.");
      expect(t).not.toContain("cliquez sur « Relancer l'examen »");
      expect(t).not.toContain("Cliquez sur « Relancer l'examen »");
    }
  });
  it("périmé", () => {
    const t = texte(rendre("perime", examen({ termineLe: new Date("2026-12-07T09:54:00Z") })));
    expect(t).toContain(
      "La page a changé depuis l'examen du 07/12 à 10:54. Relancez l'examen pour un avis à jour.",
    );
  });
  it("aucun examen, indisponible", () => {
    expect(texte(rendre("aucun", null))).toContain("Aucun examen pour cette version de la page.");
    expect(texte(rendre("indisponible", null))).toContain("Indisponible (migration en attente ?).");
  });
  it("ligne de détail", () => {
    const t = texte(rendre("prete", examen({ coutUsd: 0.4 })));
    expect(t).toContain("Examen du 07/12 à 10:54 · 2 passages · 1 reprise · coût : 0,40 $");
  });
});

describe("ExamenPage : boutons", () => {
  it("« Relancer l'examen » : formulaire natif, ni en cours ni éteint", () => {
    for (const e of [
      "aucun",
      "interrompu",
      "prete",
      "a_refaire",
      "bloquee",
      "non_rendu",
      "perime",
    ] as const) {
      const h = rendre(e, examen());
      expect(h).toContain("Relancer l&#x27;examen");
      expect(h).toContain('name="memberId"');
      expect(h).toContain('name="retour"');
    }
    expect(rendre("eteint", null)).not.toContain("Relancer");
    expect(rendre("en_cours", examen({ etat: "en_cours" }))).not.toContain("Relancer");
  });
  it("aucun formulaire de forçage à l'écran, quel que soit l'état", () => {
    for (const e of ["a_refaire", "non_rendu", "perime", "prete", "bloquee"] as const) {
      expect(rendre(e, examen())).not.toContain("Publier quand même");
    }
  });
  it("résultat d'une action (?examen=)", () => {
    expect(texte(rendre("aucun", null, { resultat: "lance" }))).toContain("Examen lancé.");
    expect(texte(rendre("aucun", null, { resultat: "en-cours" }))).toContain(
      "Un examen est déjà en cours.",
    );
    expect(texte(rendre("aucun", null, { resultat: "mise-en-forme" }))).toContain(
      "Une mise en forme est en cours : réessayez dans quelques minutes.",
    );
    expect(texte(rendre("aucun", null, { resultat: "refus" }))).toContain("Action réservée.");
  });
});

describe("ExamenPage : garde-fous", () => {
  it("aucun « use client » dans le bloc ni ses données", () => {
    for (const f of ["ExamenPage.tsx", "examen-donnees.ts"]) {
      const src = readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
      expect(src).not.toMatch(/["']use client["']/);
    }
  });
  it("les phrases affichées passent la garde des mots interdits", () => {
    const tout = Object.keys(PHRASES_RAISONS).map((c) =>
      texte(
        rendre(
          "a_refaire",
          examen({ verdict: "a_refaire", raisons: [{ section: "presentation", code: c }] }),
        ),
      ),
    );
    for (const t of tout) expect([t, formulesInterdites(t)]).toEqual([t, []]);
  });
  it("nomSection", () => {
    expect(nomSection("presentation", "Camille")).toBe("Qui est Camille ?");
    expect(nomSection("inconnue", "Camille")).toBeUndefined();
    expect(nomSection(null, "Camille")).toBeUndefined();
    // Sections et clés de questions (questionnaire v2) se résolvent toutes.
    expect(nomSection("secteurs", "Camille")).toBe("Des exemples de secteurs que Camille connaît");
    expect(nomSection("region_aime", "Camille")).toBe("Ce que Camille aime dans sa région");
    expect(nomSection("terrain", "Camille")).toBe("Ce que Camille entend sur le terrain");
    expect(nomSection("parcours", "Camille")).toBe("Le parcours de Camille");
    expect(nomSection("etape_2_texte", "Camille")).toBe("Le parcours de Camille");
    expect(nomSection("secteur_1_phrase", "Camille")).toBe(
      "Des exemples de secteurs que Camille connaît",
    );
  });
  it("codes inconnus ignorés", () => {
    expect(raisonsAffichees(examen({ raisons: [{ code: "zzz" }] }), "Camille")).toEqual([]);
  });
});

describe("phrase « ils n'empêchent pas la mise en ligne »", () => {
  const PHRASE = "n'empêchent pas la mise en ligne";
  it("absente quand une protection bloque, présente sinon", () => {
    const bloquee = (codes: string[]) =>
      texte(rendre("bloquee", examen({ verdict: "bloquee", codesGardes: codes })));
    expect(bloquee(["coordonnee"])).not.toContain(PHRASE);
    expect(bloquee(["prix", "retrait_effacement"])).not.toContain(PHRASE);
    expect(bloquee(["prix"])).toContain(PHRASE);
  });
});

describe("photo en attente", () => {
  const x = () => examen({ verdict: "bloquee", codesGardes: ["photo_a_valider"] });
  const CONSEILS = "n'empêchent pas la mise en ligne";
  const ATTENTE =
    "Vous avez demandé une autre photo : la mise en ligne attend la nouvelle, ou votre validation.";

  it("autre photo demandée : pas de « rien n'empêche », la phrase exacte à la place", () => {
    const h = rendre("bloquee", x(), { photo: { aRefaire: true, surAValider: true } });
    const t = texte(h);
    expect(t).toContain(ATTENTE);
    expect(t).not.toContain(CONSEILS);
    expect(t).not.toContain("la valide en même temps");
  });
  it("page d'une fiche : la photo se valide depuis « À valider », aucun bouton absent cité", () => {
    for (const aRefaire of [false, true]) {
      const t = texte(
        rendre("bloquee", x(), {
          photo: { aRefaire, surAValider: false },
          resultat: "garde-photo_a_valider",
        }),
      );
      expect(t).toContain("depuis l'écran « À valider », liste « Photos à examiner »");
      expect(t).not.toContain("Valider et mettre en ligne");
      expect(t).not.toContain("bouton photo");
      expect(t).not.toContain(CONSEILS);
    }
  });
  it("page d'une fiche : un lien mène à la file des photos", () => {
    const h = rendre("bloquee", x(), { photo: { aRefaire: true, surAValider: false } });
    expect(h).toContain('a-valider?file=photos-a-valider"');
  });
  it("sur « À valider », photo simplement en attente : le texte habituel reste", () => {
    const t = texte(rendre("bloquee", x(), { photo: { aRefaire: false, surAValider: true } }));
    expect(t).toContain("« Valider et mettre en ligne » la valide en même temps.");
    expect(t).toContain(CONSEILS);
  });
});
