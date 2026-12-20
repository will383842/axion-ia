// Carte « appel réel » branchée dans les DEUX vues (ancienne et V10) : rendu HTML statique, données fictives.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
const { action } = vi.hoisted(() => ({
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("../appel/appel-actions", () => ({
  prendreAppel: action("prendre"),
  noterEssaiAppel: action("essai"),
  noterContactAppel: action("contact"),
  demanderMessageAppel: action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(vi.fn(), { $$FORM_ACTION: () => ({ action: "/__sortie" }) }),
}));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: action("rappel"),
  formulaireEssaiPersonne: action("essai-ancien"),
}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: action("garde"),
  formulaireRappelGarde: action("rappel-garde"),
}));

import { INTERDITS_V10_TEXTES } from "../../_v10/__tests__/interdits";
import { VueDemandesV10 } from "../../_v10/VueDemandesV10";
import type { ContexteEspace } from "../../_vues/contexte";
import { construireAppel } from "../appel/construire-appel";
import { VueDemandes } from "../VueDemandes";
import type { DemandeEspace } from "../types";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEMANDE = "11111111-1111-4111-8111-111111111111";
const JETON = "jeton-de-test";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const NOW = new Date("2026-12-19T09:00:00Z"); // 10 h à Paris
const heures = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
const COORD = {
  entreprise: "Société Exemple-Alpha",
  contact: "Camille Exemple",
  telephone: "0600000000",
  email: "camille.exemple@exemple.invalid",
  ville: "Villeexemple",
  message: "Texte-confidentiel-du-client",
};
const FAITS = {
  secteur: "Bâtiment",
  effectif: "Petite ou moyenne entreprise",
  departement: "Département 38",
  besoin: null,
};
const PLAT = {
  entreprise: COORD.entreprise,
  contactNom: COORD.contact,
  telephone: COORD.telephone,
  email: COORD.email,
  ville: COORD.ville,
  message: COORD.message,
};
const RIEN = {
  entreprise: null,
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
};

type Etat = "offre" | "pris" | "essai" | "echue";
function demande(etat: Etat, regime: string | null = "appel_v4"): DemandeEspace {
  const lue = etat === "pris" || etat === "essai";
  const appel = construireAppel(
    {
      regime,
      appelEtat: etat === "essai" ? "essai" : "option",
      appelPrisAt: etat === "offre" ? null : heures(-1),
      appelJusquAt: etat === "echue" ? heures(-0.5) : heures(8),
      appelProlongations: etat === "essai" ? 1 : null,
      appelContactId: null,
      repriseAt: null,
      test: false,
      rappelSouhaite: true, // le téléphone n'est montré qu'avec l'accord du client
      coordonnees: COORD,
      faits: etat === "offre" ? FAITS : null,
    },
    NOW,
  );
  return {
    id: DEMANDE,
    creeAt: new Date("2026-12-19T09:05:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-19T09:05:00Z"),
      transmiseAt: new Date("2026-12-19T09:05:00Z"),
      fenetreRappelFinAt: null,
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
      regime,
    },
    emailNonRemis: false,
    ...(lue ? PLAT : RIEN),
    rappelSouhaite: true,
    ...(appel ? { appel } : {}),
  };
}

const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: JETON, base: BASE };
const CONSOLE: ContexteEspace = { mode: "console", id: ID, base: "/fr/console/x/espace" } as never;
const ancienne = (d: DemandeEspace, resultat = null as never) =>
  renderToStaticMarkup(
    <VueDemandes
      demandes={[d]}
      maintenant={NOW}
      id={ID}
      jeton={JETON}
      base={BASE}
      resultat={resultat}
    />,
  ).replaceAll("&#x27;", "'");
const v10 = (d: DemandeEspace, contexte = CONTEXTE, resultat = null as never) =>
  renderToStaticMarkup(
    <VueDemandesV10
      dossier={{ id: ID, prenom: "Camille" } as never}
      demandes={[d]}
      maintenant={NOW}
      contexte={contexte}
      resultat={resultat}
    />,
  ).replaceAll("&#x27;", "'");
const VUES: Array<[string, (d: DemandeEspace) => string]> = [
  ["ancienne", (d) => ancienne(d)],
  ["V10", (d) => v10(d)],
];
const plein = (h: string) => (h.match(/data-action-principale/g) ?? []).length;

describe.each(VUES)("carte appel dans la vue %s", (_nom, rendre) => {
  it("à prendre : faits, délai en clair, un seul bouton « Je prends », aucune coordonnée", () => {
    const h = rendre(demande("offre"));
    expect(h).toContain("Département 38");
    expect(h).toContain("Je prends");
    expect(plein(h)).toBe(1);
    for (const m of Object.values(COORD)) expect(h).not.toContain(m);
    expect(h).toMatch(/Jusqu.à|jusqu.à/);
  });
  it("formulaire de prise : champs cachés id, jeton, demandeId, cleEnvoi", () => {
    const h = rendre(demande("offre"));
    expect(h).toContain(`name="id" value="${ID}"`);
    expect(h).toContain(`name="jeton" value="${JETON}"`);
    expect(h).toContain(`name="demandeId" value="${DEMANDE}"`);
    expect(h).toMatch(/name="cleEnvoi" value="[0-9a-f-]{36}"/);
  });
  it("prise : coordonnées du client, un seul bouton plein, « J'ai parlé au client »", () => {
    const h = rendre(demande("pris"));
    expect(h).toContain(COORD.entreprise);
    expect(h).toContain(COORD.email);
    expect(h).toContain("tel:0600000000");
    expect(h).toContain("J'ai parlé au client");
    expect(plein(h)).toBe(1);
  });
  it("prise : « J'ai essayé » porte prolongationsVues à 0", () => {
    const h = rendre(demande("pris"));
    expect(h).toContain("pas de réponse");
    expect(h).toContain('name="prolongationsVues" value="0"');
  });
  it("essai : coordonnées toujours là, « écrire au client » proposé (le moteur a ce geste), un seul bouton plein", () => {
    // Sans limite initiale lisible (ici aucune heure de réception ni limite posée), pas de second « J'ai essayé » : le serveur le refuserait aussi.
    const h = rendre(demande("essai"));
    expect(h).toContain(COORD.telephone);
    expect(h).toContain("Écrire au client");
    expect(h).toContain("/__message");
    expect(h).not.toContain('name="prolongationsVues"');
    expect(plein(h)).toBe(1);
  });
  it("échue : « trop tard », ni coordonnées ni bouton", () => {
    const h = rendre(demande("echue"));
    expect(h).toContain("Trop tard");
    for (const m of Object.values(COORD)) expect(h).not.toContain(m);
    expect(plein(h)).toBe(0);
    expect(h).not.toContain("Je prends");
  });
  it("aucun mot interdit, « Axion-IA.com » en entier", () => {
    for (const e of ["offre", "pris", "essai", "echue"] as const) {
      const h = rendre(demande(e));
      for (const [nom, motif] of INTERDITS_V10_TEXTES) expect(h, nom).not.toMatch(motif);
      expect(h).not.toMatch(/Axion(?!-IA\.com)/);
    }
  });
  it("résultat après un clic : bandeau sur la bonne demande seulement", () => {
    const deja = demande("pris");
    const lu = { demandeId: DEMANDE, resultat: { fait: "pris" } } as never;
    const autre = {
      demandeId: "22222222-2222-4222-8222-222222222222",
      resultat: { fait: "pris" },
    } as never;
    const avec = rendre === VUES[0]![1] ? ancienne(deja, lu) : v10(deja, CONTEXTE, lu);
    const sans = rendre === VUES[0]![1] ? ancienne(deja, autre) : v10(deja, CONTEXTE, autre);
    expect(avec).toContain(`id="resultat-demande-${DEMANDE}"`);
    expect(sans).not.toContain(`id="resultat-demande-`);
  });
});

describe("carte appel : lecture seule en console, ancien affichage sans demande appel", () => {
  it("console : la carte se lit, aucun formulaire ni bouton", () => {
    const h = v10(demande("pris"), CONSOLE);
    expect(h).toContain(COORD.entreprise);
    expect(h).not.toContain("<form");
    expect(plein(h)).toBe(0);
  });
  it("sans `appel` : ni carte appel ni formulaire d'appel, même rendu avec ou sans la clé", () => {
    const sans = demande("pris", null);
    const explicite: DemandeEspace = { ...sans, appel: undefined };
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      const h = rendre(sans);
      expect(h).not.toContain("data-action-principale");
      expect(h).not.toContain('name="cleEnvoi"');
      expect(rendre(explicite)).toBe(h);
    }
  });
});

describe("clés d'envoi : une par formulaire", () => {
  const apresLimite = (): DemandeEspace => {
    const d = demande("essai");
    return { ...d, appel: { ...d.appel!, finInitiale: heures(-2) } };
  };
  it("contact et essai : deux clés distinctes (le message n'est pas proposé), jamais partagées entre formulaires", () => {
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      const cles = [
        ...rendre(apresLimite()).matchAll(/name="cleEnvoi" value="([0-9a-f-]{36})"/g),
      ].map((m) => m[1]!);
      expect(cles.length).toBeGreaterThanOrEqual(2); // contact, essai
      expect(new Set(cles).size).toBe(cles.length);
    }
  });
  it("deux rendus d'une même carte ne réutilisent aucune clé", () => {
    const lire = (h: string) =>
      [...h.matchAll(/name="cleEnvoi" value="([0-9a-f-]{36})"/g)].map((m) => m[1]!);
    const a = lire(ancienne(apresLimite()));
    const b = lire(ancienne(apresLimite()));
    expect(a.filter((c) => b.includes(c))).toEqual([]);
  });
});

describe("en-tête de la rubrique avec une carte appel", () => {
  const TEXTE_APPEL = "Appuyez sur « Je prends », puis appelez le client avant l'heure indiquée.";
  const ANCIEN = "Vous pouvez rappeler le client vous-même";
  it("carte active : une seule consigne, celle du bouton ; l'ancienne consigne contradictoire disparaît", () => {
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      const h = rendre(demande("offre"));
      expect(h).toContain(TEXTE_APPEL);
      expect(h).not.toContain(ANCIEN);
    }
  });
  it("carte active : la ligne « pas une obligation » est remplacée dans les deux vues, jamais affichée telle quelle", () => {
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      const h = rendre(demande("offre"));
      expect(h).toContain(
        "Vous pouvez aussi ne rien faire : Axion-IA.com appelle le client à l'heure indiquée.",
      );
      expect(h).not.toContain("pas une obligation");
      expect(h).not.toContain("rien ne vous est demandé");
    }
  });
  it("carte échue ou sans carte appel : la ligne habituelle reste, inchangée", () => {
    const HABITUELLE = "C'est une possibilité, pas une obligation : rien ne vous est demandé.";
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      expect(rendre(demande("echue"))).toContain(HABITUELLE);
      expect(rendre(demande("pris", null))).toContain(HABITUELLE);
      expect(rendre(demande("pris", null))).not.toContain("ne rien faire");
    }
  });
  it("carte échue : aucune consigne « Je prends » ni ancienne consigne", () => {
    for (const rendre of [ancienne, (d: DemandeEspace) => v10(d)]) {
      const h = rendre(demande("echue"));
      expect(h).not.toContain("Je prends");
      expect(h).not.toContain(ANCIEN);
    }
  });
  it("sans carte appel : l'en-tête habituel reste", () => {
    expect(ancienne(demande("pris", null))).toContain(ANCIEN);
  });
});

describe("« demander le message » suit la réception du régime appel", () => {
  const vue = (messageDisponible: boolean) => [
    renderToStaticMarkup(
      <VueDemandes
        demandes={[demande("essai")]}
        maintenant={NOW}
        id={ID}
        jeton={JETON}
        base={BASE}
        messageDisponible={messageDisponible}
      />,
    ),
    renderToStaticMarkup(
      <VueDemandesV10
        dossier={{ id: ID, prenom: "Camille" } as never}
        demandes={[demande("essai")]}
        maintenant={NOW}
        contexte={CONTEXTE}
        messageDisponible={messageDisponible}
      />,
    ),
  ];
  it("réception allumée : le bouton est proposé (ancienne vue et V10)", () => {
    for (const h of vue(true)) expect(h).toContain("/__message");
  });
  it("réception éteinte : le bouton disparaît, le reste de la carte est là", () => {
    for (const h of vue(false)) {
      expect(h).not.toContain("/__message");
      expect(h).toContain(COORD.telephone);
    }
  });
});
