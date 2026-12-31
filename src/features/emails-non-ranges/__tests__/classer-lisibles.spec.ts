/**
 * Masquer moins sans laisser lire un code : ce qui n'est pas un code reste lisible (numéro annoncé, article de
 * loi, formulaire, adresse, salle, certification, année, montant rond). Objets et extraits tous inventés.
 */
import { describe, expect, it } from "vitest";

import { classer, type MessageATrier } from "../classer";

const tri = (fromAddress: string, subject: string, summary: string) => {
  const m: MessageATrier = {
    fromAddress,
    sender: "",
    toAddress: "contact@axion-ia.com",
    ccAddress: "",
    subject,
    summary,
  };
  const t = classer(m, {});
  if (!("garde" in t)) throw new Error(`écarté : ${t.exclu}`);
  return t.garde;
};

type Lisible = readonly [expediteur: string, objet: string, extrait: string];

function resteLisible(cas: readonly Lisible[]): void {
  it.each(cas)("%s : « %s » / « %s »", (de, objet, extrait) => {
    const g = tri(de, objet, extrait);
    expect([g.objet, g.extrait]).toEqual([objet, extrait]);
  });
}

type Secret = readonly [expediteur: string, objet: string, extrait: string, secret: string];

function resteIllisible(cas: readonly Secret[]): void {
  it.each(cas)("%s : « %s » / « %s »", (de, objet, extrait, secret) => {
    const g = tri(de, objet, extrait);
    expect(JSON.stringify([g.objet, g.extrait, g.nom])).not.toContain(secret);
  });
}

const URSSAF = "gestion@urssaf.fr";
const OPCO = "conseil@akto.fr";
const BANQUE = "conseiller@qonto.com";
const PERSONNE = "alice@exemple-fictif.fr";
const ROBOT = "noreply@exemple-fictif.fr";

describe("les onze cas rendus illisibles pour rien", () => {
  resteLisible([
    [URSSAF, "Votre question", "Voir l'article L6353-1 du contrat."],
    [OPCO, "Accord", "Votre prise en charge n° 2612345 est acceptée."],
    [OPCO, "Dossier reçu", "Notre référence DA-2026-00123."],
    ["sie@dgfip.finances.gouv.fr", "Déclaration", "Utilisez le formulaire 3310CA3."],
    ["noreply@urssaf.fr", "Contrôle", "Nos bureaux : 117 rue de Rivoli."],
    ["ne-pas-repondre@francetravail.fr", "RAPPEL", "Votre actualisation est attendue."],
    [OPCO, "Convocation", "Rendez-vous salle 204, session SESS-2027-004."],
    ["contact@francecompetences.fr", "Enregistrement", "La certification RS6776 est active."],
    [PERSONNE, "Re: 2027", "Bien noté, merci."],
    [PERSONNE, "Budget", "5000"],
    ["jean@google.com", "Formation", "Nous avons 2500 collaborateurs."],
  ]);
});

describe("un vrai code jamais, même près de ces mots", () => {
  resteIllisible([
    [BANQUE, "Accès", "Saisissez la référence 482913.", "482913"],
    [BANQUE, "Accès", "Référence 482913 pour valider.", "482913"],
    [BANQUE, "Accès", "Voici le numéro 482913.", "482913"],
    [BANQUE, "Votre code", "Numéro 482913.", "482913"],
    [BANQUE, "Accès", "Saisissez 2048 pour valider.", "2048"],
    [BANQUE, "Accès", "Saisissez 2500 euros puis validez.", "2500"],
    [BANQUE, "Accès", "Saisissez 482913€", "482913"],
    [BANQUE, "Accès", "client 482913", "482913"],
    [BANQUE, "Accès", "Saisissez KZQWP maintenant.", "KZQWP"],
    [BANQUE, "Accès", "Tapez 482 sur le clavier.", "482"],
    [BANQUE, "KZQWPT", "Bonjour.", "KZQWPT"],
    [BANQUE, "Accès", "Xk9#mP", "Xk9#mP"],
    ["alerte@boursorama.com", "Accès", "482913 pour valider.", "482913"],
    [ROBOT, "Accès", "Code de connexion, salle 482 rue fictive", "482"],
    [PERSONNE, "Votre code", "2027", "2027"],
    [PERSONNE, "482913", "Bonjour.", "482913"],
    [ROBOT, "2027", "Bonjour.", "2027"],
    [BANQUE, "5000", "Bonjour.", "5000"],
  ]);
});

// Les quatre-vingts messages de la relecture, réinventés : mêmes familles, mêmes nombres.
describe("robots (20)", () => {
  resteIllisible([
    [ROBOT, "KZQWPT", "", "KZQWPT"],
    [ROBOT, "Accès", "Appuyez sur 739 sur votre téléphone.", "739"],
    [ROBOT, "Accès", "Ouvrir app.exemple.fr?t=Xy12Ab", "Xy12Ab"],
    [ROBOT, "918273", "", "918273"],
    [ROBOT, "Accès", "Utilisez 5567 dans l'application.", "5567"],
    [ROBOT, "Accès", "G-664201", "664201"],
    [ROBOT, "Votre code", "BNMPLK", "BNMPLK"],
    [ROBOT, "Accès", "Jeton QW12-ER34", "QW12-ER34"],
    [ROBOT, "Accès", "mdp : Nuage!7x", "Nuage!7x"],
    [ROBOT, "Accès", "pwd: Orage44", "Orage44"],
    [ROBOT, "Accès", "12 34 56", "12 34 56"],
    [ROBOT, "Accès", "704-118", "704-118"],
    [ROBOT, "Accès", "PIN 0917", "0917"],
    [ROBOT, "Accès", "Token: ab99cd12", "ab99cd12"],
    [ROBOT, "Accès", "Mot de passe provisoire Lune8#Kp", "Lune8#Kp"],
    ["securite@exemple-fictif.fr", "Accès", "662 001", "662 001"],
    ["verification@exemple-fictif.fr", "PLMOKN", "", "PLMOKN"],
    ["auth@exemple-fictif.fr", "Accès", "Votre nombre : 381", "381"],
    ["do-not-reply@exemple-fictif.fr", "2027", "", "2027"],
    ["no-reply@exemple-fictif.fr", "Accès", "Digicode 4471", "4471"],
  ]);
});

describe("banques et services sans en-tête (16)", () => {
  resteIllisible([
    [BANQUE, "Accès", "Saisissez 482913.", "482913"],
    [BANQUE, "Accès", "Utilisez AB12CD34.", "AB12CD34"],
    [BANQUE, "Accès", "Entrez 664 201", "664 201"],
    [BANQUE, "918273", "", "918273"],
    [BANQUE, "Accès", "Saisissez 2048", "2048"],
    [BANQUE, "Accès", "client 771204", "771204"],
    [BANQUE, "Accès", "Saisissez 9921€", "9921"],
    ["a@bnpparibas.com", "Accès", "Tapez QSDFG", "QSDFG"],
    ["a@bnpparibas.com", "Accès", "Composez 506", "506"],
    ["service@paypal.com", "Accès", "Xk9#mP", "Xk9#mP"],
    ["service@paypal.com", "HJKLMW", "", "HJKLMW"],
    ["a@microsoft.com", "Accès", "Enter 4471 now", "4471"],
    ["a@google.com", "Accès", "G-305518", "305518"],
    ["a@fortuneo.fr", "Accès", "Votre nombre est 88213", "88213"],
    ["a@wise.com", "Accès", "Code : ZXCVBN", "ZXCVBN"],
    ["a@n26.com", "Accès", "Identifiant temporaire TR45GH90", "TR45GH90"],
  ]);
});

describe("personnes sans en-tête (16)", () => {
  resteIllisible([
    [PERSONNE, "482913", "", "482913"],
    [PERSONNE, "Accès", "664201", "664201"],
    [PERSONNE, "Accès", "mdp Tulipe22", "Tulipe22"],
    [PERSONNE, "Accès", "pwd: Orage!", "Orage!"],
    [PERSONNE, "Accès", "pwd Orage44", "Orage44"],
    [PERSONNE, "Accès", "Le digicode est 4471", "4471"],
    [PERSONNE, "Accès", "mdp : Soleil!2x", "Soleil!2x"],
    [PERSONNE, "Accès", "Mot de passe : Azerty!9", "Azerty!9"],
    [PERSONNE, "Accès", "Code : 55 01 98", "55 01 98"],
    [PERSONNE, "Accès", "Your code: XKQPTR", "XKQPTR"],
    [PERSONNE, "Accès", "Token: 310877", "310877"],
    [PERSONNE, "Accès", "Jeton : AB12-CD34", "AB12-CD34"],
    [PERSONNE, "Accès", "Passcode: 7741", "7741"],
    [PERSONNE, "Accès", "Voici votre code. 208844", "208844"],
    [PERSONNE, "Accès", "602 915 est votre code", "602 915"],
    [PERSONNE, "Code de connexion", "117733", "117733"],
  ]);
});

describe("pièces d'identité et IBAN envoyés par un automate ou une banque (4 masqués, 2 limites)", () => {
  resteIllisible([
    [ROBOT, "Pièce", "Passeport 12AB34567", "12AB34567"],
    [ROBOT, "Pièce", "Carte d'identité 880692310285", "880692310285"],
    [ROBOT, "Compte", "IBAN FR76 3000 0000 0000 0000 0000 097", "3000 0000"],
    ["a@bnpparibas.com", "Pièce", "Passeport 12AB34567", "12AB34567"],
  ]);

  // Limite connue : un numéro long n'est pas un code (4 à 8 chiffres). La ligne reste à traiter.
  it.each([
    ["Compte", "IBAN FR76 3000 0000 0000 0000 0000 097"],
    ["Pièce", "Permis 130675300123"],
  ])("%s de banque : ligne ni rangée ni écartée", (objet, extrait) => {
    expect(tri(BANQUE, objet, extrait).rangement).toBeNull();
  });
});

describe("avis d'administration (12)", () => {
  resteLisible([
    [URSSAF, "Appel de cotisations", "Montant de 1 250 € au 15/01/2027."],
    [URSSAF, "Échéance 2027", "À régler avant le 05/02/2027."],
    [URSSAF, "Votre question", "Article R.6313-3 applicable."],
    [OPCO, "Accord", "Prise en charge 2698877 validée."],
    [OPCO, "Suivi", "Réf. AKT-2027-55 à rappeler."],
    [OPCO, "Planning", "Session SESS-2027-012, salle 12."],
    [OPCO, "Effectif", "Déclaration pour 1200 salariés."],
    ["a@francecompetences.fr", "Certification", "Fiche RNCP37123 publiée."],
    ["a@francetravail.fr", "Visite", "Au 12 bis avenue Fictive."],
    ["a@dgfip.finances.gouv.fr", "Formulaire", "Le cerfa 2065 est attendu."],
    ["a@banque-france.fr", "Bilan 2026", "Les comptes 2026 sont reçus."],
    ["a@akto.fr", "Financement", "Nous finançons 2100 € en 2027."],
  ]);
});

describe("personnes aux numéros lisibles (10)", () => {
  resteLisible([
    [PERSONNE, "Dossier 482913", "Mon dossier est complet."],
    [PERSONNE, "Facture", "La facture 20260042 est réglée."],
    [PERSONNE, "Devis", "Accord pour 12 500 € HT."],
    [PERSONNE, "Rentrée", "2027"],
    [PERSONNE, "2027", "À très vite."],
    [PERSONNE, "Enveloppe", "25 000"],
    [PERSONNE, "Référence", "Référence 7788 à rappeler."],
    [PERSONNE, "Effectif", "Nous sommes 1200 salariés."],
    [PERSONNE, "Adresse", "117 rue de Rivoli, à Paris."],
    [PERSONNE, "Session", "Inscription en salle 204."],
  ]);
});
