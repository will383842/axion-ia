// @vitest-environment node
// [DEM-1e] La rubrique « Demandes reçues » : textes mot pour mot, états, bouton, garde-fous.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: async () => {},
  formulaireEssaiPersonne: async () => {},
}));

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import type { LigneRappel } from "@/lib/equipe/etat-rappel";

import { TEXTES_DEMANDES } from "../textes-demandes";
import { VueDemandes } from "../VueDemandes";
import type { DemandeEspace } from "../types";

const ICI = dirname(fileURLToPath(import.meta.url));

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const PROPS = { id: ID, jeton: "jeton-de-test", base: `/apporteur/dossier/${ID}/jeton-de-test` };

/** Texte lu à l'écran : balises retirées, espaces réduits, entités décodées. */
function texte(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<\/?(?:strong|em|b|span)(?: [^>]*)?>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/[  ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * « encore {durée} » est le seul mot du compte à rebours, écrit tel quel par la conception (§ 7.2 et
 * § 7.3 : « Mots : encore {durée} »). Le filtre des challenges le range parmi ses formules (« encore N »)
 * ; il est donc écarté ici, et la contradiction est signalée dans la PR. Tout le reste s'applique.
 */
const sansEncore = (trouvees: string[]): string[] => trouvees.filter((f) => f !== "« encore N »");

const ligne = (sur: Partial<LigneRappel> = {}): LigneRappel => ({
  informe: "avec_coordonnees",
  creeAt: new Date("2026-12-07T09:05:00Z"), // lundi 7 décembre, 10 h 05 à Paris
  transmiseAt: new Date("2026-12-07T09:05:00Z"),
  fenetreRappelFinAt: new Date("2026-12-07T13:05:00Z"), // 14 h 05
  rappelPersonneAt: null,
  repriseAt: null,
  repriseMotif: null,
  rappelAxionAt: null,
  rappelAxionIssue: null,
  relance1At: null,
  relance2At: null,
  relancesMotif: null,
  calendlyEventId: null,
  issue: "en_cours",
  ...sur,
});

const demande = (sur: Partial<DemandeEspace> = {}): DemandeEspace => ({
  id: "11111111-1111-4111-8111-111111111111",
  creeAt: new Date("2026-12-07T09:05:00Z"),
  avecCoordonnees: true,
  ligne: ligne(),
  emailNonRemis: false,
  entreprise: "Martin SARL",
  contactNom: "Paul Martin",
  telephone: "0600000000",
  email: "paul@example.invalid",
  ville: "Lyon",
  message: "Bonjour, un projet.",
  rappelSouhaite: true,
  ...sur,
});

function rendu(demandes: DemandeEspace[], maintenant: Date): string {
  return renderToStaticMarkup(
    <VueDemandes {...PROPS} demandes={demandes} maintenant={maintenant} />,
  );
}

// Lundi 7 décembre 2026, 10 h 53 à Paris : il reste 3 h 12 jusqu'à 14 h 05.
const MATIN = new Date("2026-12-07T09:53:00Z");

describe("[DEM-1e] textes mot pour mot", () => {
  it("titre et en-tête", () => {
    expect(TEXTES_DEMANDES.titre).toBe("Demandes reçues");
    const t = texte(rendu([], MATIN));
    expect(t).toContain(
      "Quand une entreprise écrit depuis votre page, sa demande arrive ici et vous recevez un e-mail.",
    );
    expect(t).toContain(
      "Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée sur la demande. Ensuite, Axion-IA.com s'en occupe.",
    );
    expect(t).toContain("C'est une possibilité, pas une obligation : rien ne vous est demandé.");
  });

  it("en-tête selon le régime : avec garde = offre (bouton), sans garde = fenêtre de rappel", () => {
    const garde = {
      regime: "garde_v3",
      gardeJusquAt: new Date("2026-12-07T17:00:00Z"),
    } as unknown as NonNullable<DemandeEspace["garde"]>;
    const avec = texte(rendu([demande({ garde })], MATIN));
    expect(avec).toContain(
      "Vous avez jusqu'à l'heure indiquée sur chaque demande pour la prendre : touchez « Je prends cette demande » et elle est pour vous. Après cette heure, Axion-IA.com s'en occupe.",
    );
    expect(avec).not.toContain("Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée");
    const sans = texte(rendu([demande()], MATIN));
    expect(sans).toContain("Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée");
    expect(sans).not.toContain("touchez « Je prends cette demande »");
  });

  it("état vide", () => {
    expect(texte(rendu([], MATIN))).toContain(
      "Aucune demande pour l'instant. Quand une entreprise écrira depuis votre page, vous la verrez ici.",
    );
  });

  it("le message d'erreur est celui de la fiche", () => {
    expect(TEXTES_DEMANDES.erreur).toBe(
      "Vos demandes n'ont pas pu être affichées. Rechargez la page dans un instant.",
    );
  });

  it("carte avec coordonnées : titre, date de réception, coordonnées, souhait, message", () => {
    const t = texte(rendu([demande()], MATIN));
    expect(t).toContain("Martin SARL");
    expect(t).toContain("Message reçu le lundi 7 décembre à 10 h 05");
    expect(t).toContain("Contact : Paul Martin");
    expect(t).toContain("Téléphone : 0600000000");
    expect(t).toContain("E-mail : paul@example.invalid");
    expect(t).toContain("Ville : Lyon");
    expect(t).toContain("Souhaite, si possible, être rappelé par vous : oui");
    expect(t).toContain("Message : « Bonjour, un projet. »");
    expect(rendu([demande()], MATIN)).toContain('href="tel:0600000000"');
  });
});

describe("[DEM-1e] le bloc « rappel » selon l'état", () => {
  it("fenêtre ouverte, échéance aujourd'hui : heure et « encore … »", () => {
    expect(texte(rendu([demande()], MATIN))).toContain(
      "Si vous le souhaitez, vous pouvez rappeler ce client vous-même jusqu'à 14 h 05 (encore 3 h 12). Ensuite, Axion-IA.com le rappelle.",
    );
  });

  it("fenêtre ouverte, échéance le lendemain : « demain », pas de chronomètre", () => {
    const d = demande({
      ligne: ligne({
        creeAt: new Date("2026-12-07T16:30:00Z"),
        fenetreRappelFinAt: new Date("2026-12-08T10:30:00Z"),
      }),
    });
    const t = texte(rendu([d], new Date("2026-12-07T16:40:00Z")));
    expect(t).toContain(
      "Si vous le souhaitez, vous pouvez rappeler ce client vous-même jusqu'à demain 11 h 30. Ensuite, Axion-IA.com le rappelle.",
    );
    expect(t).not.toContain("encore");
  });

  it("fenêtre ouverte, échéance lundi : le nom du jour", () => {
    const d = demande({
      ligne: ligne({
        creeAt: new Date("2026-12-11T17:30:00Z"),
        fenetreRappelFinAt: new Date("2026-12-14T11:30:00Z"),
      }),
    });
    const t = texte(rendu([d], new Date("2026-12-11T17:35:00Z")));
    expect(t).toContain("jusqu'à lundi 12 h 30. Ensuite");
    expect(t).not.toContain("encore");
  });

  it("après la fenêtre, reprise par Will ou e-mail non remis : Axion-IA.com rappelle", () => {
    const apres = new Date("2026-12-07T14:00:00Z");
    const phrase =
      "Axion-IA.com rappelle ce client. Vous pouvez toujours le joindre si vous le souhaitez : indiquez-le ici pour éviter un double appel.";
    expect(texte(rendu([demande()], apres))).toContain(phrase);
    // Reprise : « s'occupe », jamais « vous pouvez toujours le joindre ».
    const repris = texte(
      rendu([demande({ ligne: ligne({ repriseAt: MATIN, repriseMotif: "will" }) })], MATIN),
    );
    expect(repris).toContain("Axion-IA.com s'occupe de cette demande.");
    expect(repris).not.toContain("Vous pouvez toujours le joindre");
    expect(texte(rendu([demande({ emailNonRemis: true })], MATIN))).toContain(phrase);
  });

  it("Axion-IA.com a noté son appel : phrase et date, plus de bouton", () => {
    const d = demande({
      ligne: ligne({
        rappelAxionAt: new Date("2026-12-08T10:00:00Z"),
        rappelAxionIssue: "joint",
      }),
    });
    const html = rendu([d], new Date("2026-12-08T12:00:00Z"));
    expect(texte(html)).toContain("Axion-IA.com a rappelé ce client le 08/12.");
    expect(texte(html)).not.toContain("J'ai parlé au client");
  });

  it("la personne a cliqué : phrase, date et heure, plus de bouton", () => {
    const d = demande({ ligne: ligne({ rappelPersonneAt: new Date("2026-12-07T10:02:00Z") }) });
    const html = rendu([d], MATIN);
    expect(texte(html)).toContain(
      "Vous avez indiqué avoir rappelé ce client le 07/12 à 11 h 02. Axion-IA.com ne le rappelle pas.",
    );
    expect(texte(html)).not.toContain("J'ai parlé au client");
  });
});

describe("[DEM-1e] le bouton « J'ai parlé au client »", () => {
  it("présent tant que personne n'a noté d'appel, avec confirmation native sans JavaScript", () => {
    const html = rendu([demande()], MATIN);
    expect(html).toContain("<details");
    const t = texte(html);
    expect(t).toContain("J'ai parlé au client");
    expect(t).toContain(
      "Vous confirmez avoir parlé à Martin SARL (pas seulement laissé un message) ?",
    );
    expect(t).toContain("Oui, je lui ai parlé");
    expect(t).toContain("Annuler");
    expect(t).toContain("J'ai essayé, pas de réponse");
    expect(t).toContain(
      "Pas de réponse ? Cliquez sur « J'ai essayé, pas de réponse », pas sur celui-ci.",
    );
    expect(t).not.toContain("Axion-IA.com rappellera le client.");
    expect(t).toContain(
      "Ce clic évite un double appel. Ce n'est pas une déclaration : pour que l'entreprise vous soit attribuée, déclarez-la depuis votre espace.",
    );
    // La phrase ne vaut que pour « J'ai parlé » : elle est dans son détail, pas sous « J'ai essayé ».
    const detail = /<details[\s\S]*<\/details>/.exec(html)![0];
    expect(texte(detail)).toContain("Ce clic évite un double appel.");
    expect(texte(html.replace(detail, ""))).not.toContain("Ce clic évite un double appel.");
    // La consigne est visible AVANT le clic : hors du détail, sous le bouton.
    expect(texte(detail)).not.toContain("Pas de réponse ?");
    expect(texte(html.replace(detail, ""))).toContain("Pas de réponse ? Cliquez sur");
    expect(html).toContain('name="demandeId"');
    expect(html).toContain('name="jeton"');
  });
});

describe("« J'ai essayé, pas de réponse » : vue, hiérarchie, régime garde", () => {
  it("régime garde : ni « J'ai parlé » ni « J'ai essayé » sur l'ancienne vue", () => {
    const t = texte(rendu([demande({ regimeOffre: true })], MATIN));
    expect(t).not.toContain("J'ai parlé au client");
    expect(t).not.toContain("J'ai essayé");
    expect(rendu([demande({ regimeOffre: true })], MATIN)).not.toContain("<form");
  });

  it.each(["appel_v4", "regime_futur"])(
    "régime %s : ni « J'ai parlé » ni « J'ai essayé » sur l'ancienne vue",
    (regime) => {
      const html = rendu([demande({ ligne: ligne({ regime }) })], MATIN);
      expect(texte(html)).not.toContain("J'ai parlé au client");
      expect(texte(html)).not.toContain("J'ai essayé");
      expect(html).not.toContain("<form");
    },
  );

  it("régime vide : les deux boutons restent proposés", () => {
    const t = texte(rendu([demande()], MATIN));
    expect(t).toContain("J'ai parlé au client");
    expect(t).toContain("J'ai essayé");
  });

  it("essai noté : la note (date et heure de Paris) remplace le bouton, « J'ai parlé » reste", () => {
    const html = rendu([demande({ essaiAt: new Date("2026-12-07T10:02:00Z") })], MATIN);
    const t = texte(html);
    expect(t).toContain(
      "Noté : vous avez essayé le 07/12 à 11 h 02. Axion-IA.com rappellera le client.",
    );
    expect(t).not.toContain("J'ai essayé, pas de réponse");
    expect(t).toContain("J'ai parlé au client");
  });

  it("rappel déjà noté : aucun des deux boutons", () => {
    const t = texte(
      rendu(
        [demande({ ligne: ligne({ rappelPersonneAt: new Date("2026-12-07T10:02:00Z") }) })],
        MATIN,
      ),
    );
    expect(t).not.toContain("J'ai essayé");
    expect(t).not.toContain("J'ai parlé au client");
  });

  it("hiérarchie : « J'ai essayé » est secondaire (contour, pas de fond plein), un seul fond plein par carte hors confirmation", () => {
    const html = rendu([demande()], MATIN);
    const bouton = /<button[^>]*class="([^"]*)"[^>]*>J&#x27;ai essayé/.exec(html);
    expect(bouton).not.toBeNull();
    expect(bouton![1]).toContain("border");
    expect(bouton![1]).not.toContain("bg-terracotta");
    expect(bouton![1]).not.toContain("font-bold");
    // Hors <details> (la confirmation), un seul élément à fond plein : « J'ai parlé au client ».
    const horsDetails = html.replace(/<details[\s\S]*?<\/details>/g, "<details></details>");
    const pleins = horsDetails.match(/class="[^"]*\bbg-terracotta\b(?!-)[^"]*"/g) ?? [];
    expect(pleins.length).toBe(0);
    const resume = /<summary[^>]*class="([^"]*)"/.exec(html);
    expect(resume![1]).toContain("bg-terracotta");
  });

  it("demande reprise : ni « J'ai essayé », ni « J'ai parlé », ni coordonnées ; seul le nom reste", () => {
    const t = texte(
      rendu([demande({ ligne: ligne({ repriseAt: new Date("2026-12-07T13:10:00Z") }) })], MATIN),
    );
    expect(t).not.toContain("J'ai essayé");
    expect(t).not.toContain("J'ai parlé au client");
    expect(t).toContain("Axion-IA.com s'occupe de cette demande.");
    const d = demande();
    for (const v of [d.contactNom, d.telephone, d.email]) if (v) expect(t).not.toContain(v);
    expect(t).toContain(d.entreprise ?? "");
  });
});

describe("[DEM-1e] carte sans coordonnées (#17)", () => {
  const d = demande({
    avecCoordonnees: false,
    ligne: ligne({ informe: "sans_coordonnees_deja_suivie", fenetreRappelFinAt: null }),
    entreprise: null,
    contactNom: null,
    telephone: null,
    email: null,
    ville: null,
    message: null,
    rappelSouhaite: false,
  });

  it("ni bouton, ni compte à rebours, ni coordonnée", () => {
    const html = rendu([d], MATIN);
    const t = texte(html);
    expect(t).toContain("Une demande est arrivée le 07/12. Axion-IA.com s'en occupe.");
    expect(t).not.toContain("J'ai parlé au client");
    expect(t).not.toContain("encore");
    expect(html).not.toContain("tel:");
    expect(html).not.toContain("<details");
    expect(html).not.toContain("Contact :");
  });
});

describe("[DEM-1e] garde-fous de vocabulaire", () => {
  const sourceTextes = readFileSync(join(ICI, "..", "textes-demandes.ts"), "utf8");

  it("aucune formule interdite, aucun mot de pression, dans aucun état", () => {
    const apres = new Date("2026-12-07T14:00:00Z");
    const tous = [
      rendu([], MATIN),
      rendu([demande()], MATIN),
      rendu([demande()], apres),
      rendu([demande({ ligne: ligne({ rappelPersonneAt: MATIN }) })], MATIN),
      rendu([demande({ avecCoordonnees: false })], MATIN),
    ].map(texte);
    for (const t of tous) {
      expect(sansEncore(formulesInterdites(t))).toEqual([]);
      expect(t).not.toMatch(
        /vous devez|obligatoire|délai|urgent|en retard|il vous reste|plus que|dépêch|J-\d|jours restants/i,
      );
      expect(t).not.toMatch(/indépendant|freelance|apporteur d'affaires/i);
    }
    expect(sansEncore(formulesInterdites(sourceTextes))).toEqual([]);
  });

  it("aucune mesure de la personne : le source ne soustrait ni ne compare rappelPersonneAt", () => {
    for (const f of ["VueDemandes.tsx", "textes-demandes.ts", "lecture.ts", "types.ts"]) {
      const src = readFileSync(join(ICI, "..", f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      expect(src, f).not.toMatch(/rappelPersonneAt[^;\n]*(-|minutesOuvreesEntre|getTime)/);
      expect(src, f).not.toMatch(/(minutesOuvreesEntre|getTime)[^;\n]*rappelPersonneAt/);
      expect(src, f).not.toMatch(/moyenne|\btaux\b|classement|palmar/i);
    }
  });

  it("le texte du client ne promet pas l'appel d'une personne précise (rien à ce sujet ici)", () => {
    expect(sourceTextes).not.toMatch(/vous rappelle(ra)? \{|rappelé par \{/);
  });
});
