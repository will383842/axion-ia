// @vitest-environment node

/**
 * Contrat du formulaire de rendez-vous (16/12/2026) : le serveur accepte l'ancienne ET la nouvelle
 * forme. Trois champs FACULTATIFS (entreprise, « un mot », porte) ; l'ancien formulaire, qui ne les
 * envoie pas, passe à l'identique.
 */
import { describe, expect, it } from "vitest";

import {
  CHAMPS,
  ENTREPRISE_MAX,
  PORTES,
  SITE_WEB_MAX,
  UN_MOT_MAX,
  validerFormulaire,
  jugerProfil,
  PROFIL_OBLIGATOIRE_DES,
} from "../formulaire-reservation";
import { estQuestionNomEntreprise, estQuestionSiteWeb } from "../questions";

const MAINTENANT = new Date("2026-09-01T12:00:00.000Z");
const CRENEAU = new Date("2026-09-10T09:30:00.000Z").toISOString();
const OPTIONS = {
  questions: [],
  eventTypeUri: "https://api.calendly.com/event_types/7315f013",
  maintenant: MAINTENANT,
} as const;

function saisie(over: Record<string, string> = {}): FormData {
  const fd = new FormData();
  const base: Record<string, string> = {
    [CHAMPS.debut]: CRENEAU,
    [CHAMPS.nom]: "Camille Prospect",
    [CHAMPS.email]: "camille@exemple.fr",
    [CHAMPS.format]: "visio",
    [CHAMPS.telephone]: "+33 6 39 98 12 34",
    [CHAMPS.consent]: "on",
    ...over,
  };
  for (const [k, v] of Object.entries(base)) fd.set(k, v);
  return fd;
}

describe("ancienne forme (sans les nouveaux champs)", () => {
  it("passe, et la demande ne porte aucun des trois champs", () => {
    const r = validerFormulaire(saisie(), OPTIONS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demande).not.toHaveProperty("entreprise");
    expect(r.demande).not.toHaveProperty("unMot");
    expect(r.demande).not.toHaveProperty("porte");
    expect(r.valeurs).not.toHaveProperty(CHAMPS.entreprise);
  });

  it("champs vides ou blancs = absents", () => {
    const r = validerFormulaire(
      saisie({ [CHAMPS.entreprise]: "  ", [CHAMPS.unMot]: "", [CHAMPS.porte]: "" }),
      OPTIONS,
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.demande).not.toHaveProperty("entreprise");
  });
});

describe("nouvelle forme", () => {
  it("accepte entreprise, un mot et porte, rognés", () => {
    const r = validerFormulaire(
      saisie({
        [CHAMPS.entreprise]: "  Atelier   Durand \n SAS ",
        [CHAMPS.unMot]: "  Bonjour,\r\nnous cherchons à gagner du temps.  ",
        [CHAMPS.porte]: "demande-diagnostic",
      }),
      OPTIONS,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demande.entreprise).toBe("Atelier Durand SAS");
    expect(r.demande.unMot).toBe("Bonjour,\nnous cherchons à gagner du temps.");
    expect(r.demande.porte).toBe("demande-diagnostic");
  });

  it("les deux portes connues passent", () => {
    for (const p of PORTES) {
      const r = validerFormulaire(saisie({ [CHAMPS.porte]: p }), OPTIONS);
      expect(r.ok && r.demande.porte).toBe(p);
    }
  });

  it("une porte inconnue est ignorée, jamais recopiée", () => {
    const r = validerFormulaire(saisie({ [CHAMPS.porte]: "<script>alert(1)</script>" }), OPTIONS);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demande).not.toHaveProperty("porte");
    expect(JSON.stringify(r.valeurs)).not.toContain("script");
  });

  it("« un mot » à 500 caractères passe, à 501 est refusé avec son compte (jamais tronqué)", () => {
    expect(validerFormulaire(saisie({ [CHAMPS.unMot]: "a".repeat(UN_MOT_MAX) }), OPTIONS).ok).toBe(
      true,
    );
    const r = validerFormulaire(saisie({ [CHAMPS.unMot]: "a".repeat(UN_MOT_MAX + 1) }), OPTIONS);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs[CHAMPS.unMot]).toContain("501");
    expect(r.valeurs[CHAMPS.unMot]).toHaveLength(UN_MOT_MAX + 1);
  });

  it("une entreprise trop longue est refusée", () => {
    const r = validerFormulaire(
      saisie({ [CHAMPS.entreprise]: "x".repeat(ENTREPRISE_MAX + 1) }),
      OPTIONS,
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreurs[CHAMPS.entreprise]).toBeDefined();
  });

  it("les caractères de commande sont retirés", () => {
    const r = validerFormulaire(
      saisie({ [CHAMPS.entreprise]: "Acme\u0000\u0007Corp", [CHAMPS.unMot]: "a\u001Bb" }),
      OPTIONS,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demande.entreprise).toBe("AcmeCorp");
    expect(r.demande.unMot).toBe("ab");
  });

  it("un texte de type injection reste du texte inerte (aucune interprétation côté validateur)", () => {
    const piege = `'; DROP TABLE calendly_events; -- {{7*7}} <img src=x onerror=alert(1)>`;
    const r = validerFormulaire(saisie({ [CHAMPS.unMot]: piege }), OPTIONS);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.demande.unMot).toBe(piege);
  });

  it("une erreur sur un champ nouveau renvoie TOUTES les valeurs saisies", () => {
    const r = validerFormulaire(
      saisie({
        [CHAMPS.unMot]: "z".repeat(600),
        [CHAMPS.entreprise]: "Acme",
        [CHAMPS.email]: "mauvais",
      }),
      OPTIONS,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.erreurs).sort()).toEqual([CHAMPS.email, CHAMPS.unMot].sort());
    expect(r.valeurs[CHAMPS.entreprise]).toBe("Acme");
  });
});

describe("téléphone (français et international), inchangé et toujours exigé", () => {
  const cas: Array<[string, string | null]> = [
    ["06 39 98 12 34", "+33639981234"],
    ["0639981234", "+33639981234"],
    ["+33 6 39 98 12 34", "+33639981234"],
    ["+212 6 61 23 45 67", "+212661234567"],
    ["+1 202 555 0147", "+12025550147"],
    ["abc", null],
    ["12", null],
  ];
  for (const [saisi, attendu] of cas) {
    it(`${saisi} → ${attendu ?? "refusé"}`, () => {
      const r = validerFormulaire(saisie({ [CHAMPS.telephone]: saisi }), OPTIONS);
      if (attendu === null) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.erreurs[CHAMPS.telephone]).toBeDefined();
      } else {
        expect(r.ok).toBe(true);
        if (r.ok) expect(r.demande.telephone).toBe(attendu);
      }
    });
  }

  it("vide : refusé, comme avant", () => {
    const r = validerFormulaire(saisie({ [CHAMPS.telephone]: "" }), OPTIONS);
    expect(r.ok).toBe(false);
  });
});

describe("nettoyage renforcé (relecture sécurité)", () => {
  it("retire bidi, zéro-chasse et séparateurs de ligne Unicode", () => {
    const r = validerFormulaire(
      saisie({
        [CHAMPS.entreprise]: "Ac\u202Eme\u200B Corp",
        [CHAMPS.unMot]: "a\u2028b\u2066c\u0085d",
      }),
      OPTIONS,
    );
    expect(r.ok && r.demande.entreprise).toBe("Acme Corp");
    expect(r.ok && r.demande.unMot).toBe("abcd");
  });

  it("une saisie faite seulement de caractères de commande vaut absente", () => {
    const r = validerFormulaire(
      saisie({ [CHAMPS.entreprise]: "\u0001 \u0001", [CHAMPS.unMot]: "\u200B\n\u0001" }),
      OPTIONS,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demande).not.toHaveProperty("entreprise");
    expect(r.demande).not.toHaveProperty("unMot");
  });
});

describe("rien ne part chez Calendly (contrat transitoire)", () => {
  it("le corps de la requête ne contient aucun des trois champs", async () => {
    const { corpsDeLaDemande } = await import("../reservation");
    const r = validerFormulaire(
      saisie({
        [CHAMPS.entreprise]: "EntrepriseTémoin",
        [CHAMPS.unMot]: "MotTémoin",
        [CHAMPS.porte]: "demande-diagnostic",
      }),
      OPTIONS,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const corps = JSON.stringify(corpsDeLaDemande(r.demande));
    expect(corps).not.toContain("EntrepriseTémoin");
    expect(corps).not.toContain("MotTémoin");
    expect(corps).not.toContain("demande-diagnostic");
  });
});

describe("nom de l'entreprise et site web transmis à Calendly", () => {
  const question = (libelle: string, position: number, requise: boolean) => ({
    libelle,
    type: "string" as const,
    position,
    requise,
    choix: [],
    autreAutorise: false,
    champ: `q${position}`,
  });
  const valider = (questions: ReturnType<typeof question>[], over: Record<string, string> = {}) =>
    validerFormulaire(saisie(over), { ...OPTIONS, questions });

  it("le nom du champ fixe part dans les réponses, au libellé et à la position de la question", () => {
    for (const requise of [true, false]) {
      const r = valider([question("Nom de l'entreprise", 2, requise)], {
        [CHAMPS.entreprise]: "Atelier Fictif",
      });
      expect(r.ok).toBe(true);
      if (!r.ok) continue;
      expect(r.demande.reponses).toEqual([
        { question: "Nom de l'entreprise", reponse: "Atelier Fictif", position: 2 },
      ]);
      expect(r.demande.entreprise).toBe("Atelier Fictif");
    }
  });

  it("une réponse saisie à la question elle-même n'est pas écrasée", () => {
    const r = valider([question("Nom de l'entreprise", 0, true)], {
      q0: "Saisie Directe",
      [CHAMPS.entreprise]: "Atelier Fictif",
    });
    expect(r.ok && r.demande.reponses?.map((x) => x.reponse)).toEqual(["Saisie Directe"]);
  });

  it("question obligatoire non posée et champ fixe vide : l'erreur est sur le champ entreprise", () => {
    const r = valider([question("Nom de l'entreprise", 0, true)]);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.erreurs).toEqual({ [CHAMPS.entreprise]: "Cette réponse est nécessaire." });
  });

  it("question posée (parcours privé) et laissée vide : l'erreur reste sur la question", () => {
    const r = valider([question("Nom de l'entreprise", 0, true)], { q0: "" });
    expect(!r.ok && r.erreurs).toEqual({ q0: "Cette réponse est nécessaire." });
  });

  it("site web vide : aucune réponse, aucun blocage", () => {
    const r = valider([question("Votre site web", 3, false)], { q3: "" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.demande).not.toHaveProperty("reponses");
  });

  it("site web : accepté sans contrôle de format jusqu'à 300 caractères, refusé au-delà", () => {
    const q = [question("Votre site web", 3, false)];
    expect(valider(q, { q3: "monsite.fr" }).ok).toBe(true);
    expect(valider(q, { q3: "a".repeat(SITE_WEB_MAX) }).ok).toBe(true);
    const r = valider(q, { q3: "a".repeat(SITE_WEB_MAX + 1) });
    expect(!r.ok && r.erreurs["q3"]).toContain("300 caractères");
  });
});

describe("reconnaissance des libellés", () => {
  const libelles = [
    "Nom de l'entreprise",
    "Nom de l’entreprise",
    "Nom de votre organisation",
    "Société",
    "Ville de votre entreprise",
    "Ville de l'entreprise",
    "Taille de l'entreprise",
    "Utilisez-vous déjà l'IA dans votre entreprise ?",
    "Votre site web",
    "Site internet de votre entreprise",
    "Secteur d'activité",
    "Si une personne vous a recommandé Axion-IA, indiquez son nom",
  ];

  it("nom de l'entreprise", () => {
    expect(libelles.filter(estQuestionNomEntreprise)).toEqual(libelles.slice(0, 4));
  });

  it("site web", () => {
    expect(libelles.filter(estQuestionSiteWeb)).toEqual([
      "Votre site web",
      "Site internet de votre entreprise",
    ]);
  });
});

describe("jugerProfil (« Vous êtes… »)", () => {
  const AVANT = new Date("2027-01-07T23:59:59.999Z");
  const APRES = PROFIL_OBLIGATOIRE_DES;

  it("la date de bascule est le 8 janvier 2027, à minuit UTC", () => {
    expect(PROFIL_OBLIGATOIRE_DES.toISOString()).toBe("2027-01-08T00:00:00.000Z");
  });

  it.each(["diagnostic", "projet"] as const)("%s : client passe, les autres sont refusés", (c) => {
    for (const quand of [AVANT, APRES]) {
      expect(jugerProfil(c, "client", quand)).toEqual({ verdict: "passe" });
      for (const profil of ["candidat", "partenaire", "presse", "autre"])
        expect(jugerProfil(c, profil, quand)).toEqual({ verdict: "refus-autre", profil });
    }
  });

  it("absent ou forgé : toléré avant la date, refusé à partir de la date", () => {
    for (const brut of [null, "", "<script>", "CLIENT", 3]) {
      expect(jugerProfil("diagnostic", brut, AVANT)).toEqual({ verdict: "tolere" });
      expect(jugerProfil("diagnostic", brut, APRES)).toEqual({ verdict: "refus-absent" });
    }
  });

  it.each(["apporteur", "salon", "formateur", "tour"] as const)("%s (privé) : exempté", (c) => {
    for (const brut of [null, "candidat", "x"])
      expect(jugerProfil(c, brut, APRES)).toEqual({ verdict: "passe" });
  });
});
