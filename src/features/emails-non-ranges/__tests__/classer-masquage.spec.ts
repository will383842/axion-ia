/**
 * Masquage des codes (objets et extraits fictifs). Règle : dans le doute le TEXTE est masqué et la LIGNE reste
 * visible ; un code ne se lit jamais ; un avis d'administration ne quitte jamais « À traiter » sans code dans l'objet.
 */
import { describe, expect, it } from "vitest";

import { estAdministration } from "../administration";
import { classer, type MessageATrier } from "../classer";

const msg = (p: Partial<MessageATrier>): MessageATrier => ({
  fromAddress: "alice@exemple-fictif.fr",
  sender: "",
  toAddress: "contact@axion-ia.com",
  ccAddress: "",
  subject: "Bonjour",
  summary: "Un message fictif.",
  ...p,
});
const tri = (p: Partial<MessageATrier>, entetes: Record<string, string[]> = {}) => {
  const t = classer(msg(p), entetes);
  if (!("garde" in t)) throw new Error(`écarté : ${t.exclu}`);
  return t.garde;
};

type Cas = readonly [objet: string, extrait: string, secret: string];

/** Expéditeur automatique : rien de ce qui ressemble à un code ne s'affiche. */
const CODES_AUTOMATE: readonly Cas[] = [
  ["482 913 est votre code", "", "482 913"],
  ["Voici votre code. 482913", "", "482913"],
  ["Your code: XKQPTR", "", "XKQPTR"],
  ["mdp : Soleil!2x", "", "Soleil!2x"],
  ["Token: 482913", "", "482913"],
  ["Jeton d'accès", "AB12-CD34", "AB12-CD34"],
  ["Votre clé temporaire", "ZKTMQW", "ZKTMQW"],
  ["Code de vérification", "Saisissez 77 42 19 pour continuer", "77 42 19"],
  ["Sécurité", "482-913", "482-913"],
  ["Sécurité", "4829", "4829"],
  ["Confirmation", "Saisissez : 12345678", "12345678"],
  ["Accès", "Utilisez G-482913", "482913"],
  ["Votre passcode", "Il expire bientôt : QWERTY", "QWERTY"],
  ["Your one-time password", "991 204", "991 204"],
  ["Verification", "Your OTP is 310 877", "310 877"],
  ["PIN", "Voici : 0042", "0042"],
  ["Activation", "AB12CD34", "AB12CD34"],
  ["Activation", "４８２９１３", "４８２９１３"],
  ["Connexion", "4 8 2 9 1 3", "4 8 2 9 1 3"],
  ["Connexion", "Entrez 4829\u200b13", "482913"],
  ["Your security code", "is below\n\n 604 118", "604 118"],
  ["Mot de passe provisoire", "Bienvenue ! Kx7pQ2mZ", "Kx7pQ2mZ"],
  ["Code", "Code : abcdef", "abcdef"],
  ["Nouveau dispositif", "Saisissez ce nombre : 55 01 98", "55 01 98"],
];

/** Expéditeur humain : les codes annoncés restent masqués. */
const CODES_HUMAIN: readonly Cas[] = [
  ["482 913 est votre code", "", "482 913"],
  ["Voici votre code. 482913", "", "482913"],
  ["Your code: XKQPTR", "", "XKQPTR"],
  ["mdp : Soleil!2x", "", "Soleil!2x"],
  ["Token: 482913", "", "482913"],
  ["Jeton : AB12-CD34", "", "AB12-CD34"],
  ["Passcode: 7741", "", "7741"],
  ["Votre code. Le voici : 482913", "", "482913"],
  ["Mot de passe : Azerty!9", "", "Azerty!9"],
  ["Mon code d'accès", "est le 55 01 98", "55 01 98"],
  ["Your verification code", "310877", "310877"],
  ["Code de connexion", "482913", "482913"],
];

/** Expéditeur humain : ces informations restent lisibles. */
const LISIBLES: readonly (readonly [string, string])[] = [
  ["Dossier 482913", "Mon dossier 482913 est complet."],
  ["Facture 2026-0042", "La facture 20260042 est réglée."],
  ["Facture n° 123456", "Montant : 4800 euros."],
  ["Devis de 12 500 €", "Nous validons le devis de 12 500 € HT."],
  ["Rendez-vous le 12/03/2026", "Je confirme le 12/03/2026 à 14h30."],
  ["Session 2027", "Inscription pour 2027, 8 personnes."],
  ["Numéro de dossier 7788", "Référence 7788 à rappeler."],
  ["Commande 99887766", "La commande 99887766 est partie."],
  ["Mon code postal est 69003", "Nous sommes à Lyon."],
  ["Notre code APE 6201Z", "SIRET 123 456 789 00012."],
  ["Le code du travail 2026", "Article L6313 à relire."],
  ["Mot-clé du projet", "Le mot clé retenu est formation."],
  ["Clé USB oubliée", "Vous avez oublié une clé USB mardi."],
  ["Appelez-moi", "Au 04 00 00 00 00 svp."],
  ["Budget", "Environ 25000 euros en 2027."],
  ["Effectif", "Nous sommes 1200 salariés."],
  ["Code de conduite", "Merci de signer le code de conduite 2026."],
  ["Dossier client", "Numéro client 456123, merci."],
  ["Avoir 3021", "Avoir de 350,50 € sur la facture 8812."],
  ["Planning", "Du 05/01/2027 au 09/01/2027."],
];

describe("un code ne se lit jamais", () => {
  it.each(CODES_AUTOMATE)("automate : « %s » / « %s »", (subject, summary, secret) => {
    for (const fromAddress of ["noreply@exemple-fictif.fr", "noreply@qonto.com"]) {
      const g = tri({ fromAddress, subject, summary });
      expect(JSON.stringify([g.objet, g.extrait, g.nom])).not.toContain(secret);
      expect(g.extrait).toBeNull();
      expect(g.objet).toBeNull();
    }
    const entete = tri(
      { fromAddress: "compte@exemple-fictif.fr", subject, summary },
      { "auto-submitted": ["auto-generated"] },
    );
    expect([entete.objet, entete.extrait]).toEqual([null, null]);
  });

  it.each(CODES_HUMAIN)("humain : « %s » / « %s »", (subject, summary, secret) => {
    const g = tri({ subject, summary });
    expect(JSON.stringify([g.objet, g.extrait])).not.toContain(secret);
  });

  it.each(["securite@exemple-fictif.fr", "notification@qonto.com", "account@exemple-fictif.fr"])(
    "adresse de service sans en-tête (%s) : texte masqué, ligne ni rangée ni écartée",
    (fromAddress) => {
      const g = tri({ fromAddress, subject: "Accès", summary: "482913" });
      expect([g.rangement, g.objet, g.extrait]).toEqual([null, null, null]);
    },
  );

  it("le nom affiché d'un automate ne porte pas de code", () => {
    const g = tri({ fromAddress: "Code 482913 <noreply@exemple-fictif.fr>" });
    expect(g.nom).toBeNull();
  });
});

describe("un expéditeur humain garde ses numéros, montants et dates", () => {
  it.each(LISIBLES)("« %s » / « %s »", (subject, summary) => {
    const g = tri({ subject, summary });
    expect([g.objet, g.extrait]).toEqual([subject, summary]);
  });
});

describe("avis d'administration : reste à traiter, texte masqué au moindre doute", () => {
  const URSSAF = "noreply@urssaf.fr";
  it.each([
    ["Mise en demeure", "Munissez-vous de vos identifiants de connexion."],
    ["Mise en demeure", "Mot de passe oublié ? Cliquez sur votre espace."],
    ["Avis fictif", "Code entreprise : 1234567"],
    ["Avis fictif", "Votre code de vérification : 482913"],
    ["Échéance", "Réinitialisez votre mot de passe si besoin."],
    ["Appel de cotisations", "Montant de 1 250 € au 15/01/2027."],
    ["Code entreprise 1234567 : mise à jour", "Consultez votre espace."],
    ["482913", "Un avis fictif."],
  ])("« %s » / « %s »", (subject, summary) => {
    const g = tri({ fromAddress: URSSAF, subject, summary });
    expect(g.rangement).toBeNull();
    expect(g.extrait === null || !/\d{4}/.test(g.extrait)).toBe(true);
    expect(g.objet === null || !/\d{4}/.test(g.objet)).toBe(true);
  });

  it.each([
    "Votre code de sécurité : 482913",
    "482913 est votre code",
    "Votre code de connexion",
    "Réinitialisation de votre mot de passe",
    "Your verification code",
  ])("objet qui porte le code : rangé (« %s »)", (subject) => {
    const g = tri({ fromAddress: URSSAF, subject });
    expect(g.rangement).toBe("code-connexion");
    expect([g.objet, g.extrait]).toEqual([null, null]);
  });

  it.each(["contact@urssaf.fr", "notification@urssaf.fr", "ne-pas-repondre@bpifrance.fr"])(
    "%s avec en-têtes automatiques ou de liste : à traiter",
    (fromAddress) => {
      for (const e of [
        { "auto-submitted": ["auto-generated"] },
        { "list-unsubscribe": ["<https://exemple-fictif.fr/d>"] },
        { "list-id": ["<x.exemple.fr>"] },
      ]) {
        const g = tri({ fromAddress, subject: "Mise en demeure" }, e);
        expect(g.rangement).toBeNull();
        expect(g.objet).toBe("Mise en demeure");
      }
    },
  );

  it.each([
    "a@bpifrance.fr",
    "a@agefiph.fr",
    "a@caisse-epargne.com",
    "a@greffe-tc-paris.fr",
    "a@cngtc.fr",
    "a@afnor.org",
    "a@bureauveritas.com",
    "a@certifopac.fr",
    "a@francecompetences.fr",
  ])("domaine reconnu : %s", (a) => expect(estAdministration(a)).toBe(true));

  it("un domaine qui imite un greffe n'est pas reconnu", () => {
    expect(estAdministration("a@greffe-tc-paris.fr.exemple-fictif.fr")).toBe(false);
    expect(estAdministration("a@faux-greffe.fr")).toBe(false);
  });
});
