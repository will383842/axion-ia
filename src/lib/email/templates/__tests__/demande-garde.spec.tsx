// Les 8 e-mails du régime garde (lot L5) et l'accusé n° 9 : textes IDENTIQUES au dossier validé
// (axion-plans-prive, demandes-garde/emails.md), un seul bouton, aucun mot interdit côté client.
import { describe, expect, it } from "vitest";

import { formulesInterdites } from "../../../../features/apporteurs-reseau/challenge-textes-interdits";
import { estGabaritConnu, renderEmailTemplate } from "../index";

const ESPACE = "https://axion-ia.com/apporteur/dossier/abc/jeton-secret";
const DEMANDE = "11111111-2222-4333-8444-555555555555";
const LIEN = `https://axion-ia.com/fr/demande/${DEMANDE}/1900000000.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
const plat = (s: string): string => s.replace(/\s+/g, " ").replace(/\u00a0|\u202f/g, " ");

const BASE = {
  entreprise: "Atelier Démo",
  contact: "Camille Démo",
  fonction: "gérante",
  metier: "menuiserie",
  villeEntreprise: "Villefictive",
  telephone: "06 00 00 00 00",
  message: "Je voudrais gagner du temps sur mes devis.",
  limite: "18 h 00",
  rappelA: "17 h 00",
  dateFin: "14 février 2027",
  creneauCourt: "jeudi matin",
  creneauLong: "jeudi matin (17 décembre)",
  demandeId: DEMANDE,
  lienEspace: ESPACE,
  lien: LIEN,
  prenom: "Camille",
  accord: "f",
  collaborateur: "Dominique",
  appelLe: "aujourd'hui à 14 h 20",
};

const rendre = (nom: string, extra: Record<string, unknown> = {}) =>
  renderEmailTemplate(nom as never, "fr", { ...BASE, ...extra });

const NOMS_APPORTEUR = [
  "garde-collaborateur-arrivee",
  "garde-collaborateur-rappel",
  "garde-collaborateur-reprise",
  "garde-collaborateur-creneau",
  "garde-collaborateur-derogation",
  "garde-collaborateur-annulee",
];
const NOMS_CLIENT = ["garde-client-temoin", "garde-client-message"];

describe("e-mails du régime garde : textes validés", () => {
  it("sont connus du worker", () => {
    for (const n of [...NOMS_APPORTEUR, ...NOMS_CLIENT]) expect(estGabaritConnu(n)).toBe(true);
  });

  it("n° 1 : à l'arrivée, AUCUNE coordonnée du client avant l'acceptation (verdict G4)", async () => {
    const r = await rendre("garde-collaborateur-arrivee", { rappelSouhaite: true });
    const t = plat(r.text);
    expect(r.subject).toBe("Atelier Démo vous a écrit · offre jusqu'à 18 h 00");
    expect(t).toContain("Atelier Démo (menuiserie, Villefictive).");
    expect(t).toContain("Cette entreprise a accepté d'être rappelée.");
    expect(t).toContain("Vous pouvez prendre cette demande jusqu'à 18 h 00.");
    expect(t).toContain(
      "Si vous ne la prenez pas à 18 h 00, Axion-IA.com s'en occupe. Ce n'est pas une pénalité.",
    );
    // Rien du client : ni nom, ni fonction, ni téléphone, ni message libre, même présents dans la charge.
    for (const v of ["Camille", "gérante", "06 00 00 00 00", "gagner du temps"]) {
      expect(t).not.toContain(v);
      expect(r.html).not.toContain(v);
    }
    expect(t).not.toMatch(/commission|bloqu|sans clic|rappel part|Rien d'autre ne change/i);
    expect(r.html).toContain("Voir la demande");
    expect(r.html).toContain(`href="${ESPACE}#demande-${DEMANDE}"`);
  });

  it("n° 1 : le client n'a pas demandé à être rappelé", async () => {
    const r = await rendre("garde-collaborateur-arrivee", { rappelSouhaite: false });
    expect(plat(r.text)).toContain(
      "Cette entreprise n'a pas demandé à être rappelée par téléphone.",
    );
  });

  it("n° 1 : limite du lendemain « jeudi 11 h 00 »", async () => {
    const r = await rendre("garde-collaborateur-arrivee", { limite: "jeudi 11 h 00" });
    expect(plat(r.text)).toContain(
      "Si vous ne la prenez pas jeudi à 11 h 00, Axion-IA.com s'en occupe",
    );
  });

  it("n° 2 : une heure avant", async () => {
    const r = await rendre("garde-collaborateur-rappel");
    const t = plat(r.text);
    expect(r.subject).toBe("Atelier Démo : offre jusqu'à 18 h 00");
    expect(t).toContain("Vous pouvez prendre cette demande si vous le souhaitez.");
    expect(t).toContain("Offre ouverte jusqu'à 18 h 00.");
    // Le rappel non plus ne porte aucune coordonnée du client (verdict G4).
    expect(t).not.toContain("Camille");
    expect(t).not.toContain("06 00 00 00 00");
    expect(r.html).toContain("Voir la demande");
  });

  it("n° 3 : offre terminée, prise en charge de la règle commune (article 3.5), pas une pénalité", async () => {
    const r = await rendre("garde-collaborateur-reprise");
    const t = plat(r.text);
    expect(r.subject).toBe("Atelier Démo : Axion-IA.com s'en occupe");
    expect(t).toContain("L'offre s'est terminée à 18 h 00 : Axion-IA.com s'occupe d'Atelier Démo.");
    expect(t).toContain(
      "Ce n'est pas une pénalité, et vos autres entreprises ne sont pas touchées. Comme pour toute demande traitée par Axion-IA.com, l'entreprise n'est pas déclarable pendant cette prise en charge (article 3.5 de votre contrat).",
    );
    // Verdict G2 : plus de « rien ne change » ni d'« aucun blocage ».
    expect(t).not.toMatch(
      /Aucune autre conséquence|Rien d'autre ne change|aucun blocage|sans conséquence/i,
    );
    expect(t).toContain("Une question ? Répondez à cet e-mail.");
    expect(r.html).toContain("Voir la demande");
  });

  it("n° 4 : le client a choisi un moment", async () => {
    const r = await rendre("garde-collaborateur-creneau");
    const t = plat(r.text);
    expect(r.subject).toBe("Atelier Démo : rappel souhaité jeudi matin");
    expect(t).toContain("Votre client préfère être rappelée jeudi matin (17 décembre).");
    expect(t).toContain("L'entreprise reste réservée pour vous.");
    expect(t).toContain(
      "Une fois le client rappelé, ou si personne ne répond, dites-le-nous dans votre espace.",
    );
    expect(r.html).toContain("Ouvrir la demande");
  });

  it("n° 5 : dérogation", async () => {
    const r = await rendre("garde-collaborateur-derogation");
    const t = plat(r.text);
    expect(r.subject).toBe("Atelier Démo vous est de nouveau réservée");
    expect(t).toContain(
      "Bonne nouvelle : Atelier Démo vous est de nouveau réservée jusqu'au 14 février 2027.",
    );
    expect(t).toContain(
      "La reprise de la demande est annulée. Vous pouvez la suivre dans votre espace.",
    );
  });

  it("n° 6 : réservation annulée, ton neutre, article seulement s'il est fixé", async () => {
    const sans = await rendre("garde-collaborateur-annulee");
    expect(sans.subject).toBe("Atelier Démo : réservation annulée");
    expect(plat(sans.text)).toContain(
      "La réservation d'Atelier Démo est annulée : l'entreprise nous a indiqué ne pas avoir été contactée.",
    );
    expect(plat(sans.text)).not.toContain("article");
    expect(sans.text).not.toContain("[");
    const avec = await rendre("garde-collaborateur-annulee", { article: "7.3" });
    expect(plat(avec.text)).toContain(
      "Cette décision s'appuie sur l'article 7.3 de votre avenant.",
    );
    expect(plat(avec.text)).toContain(
      "Vous pouvez nous répondre à cet e-mail pour nous donner votre version.",
    );
  });

  it("n° 7 : le témoin du client", async () => {
    const r = await rendre("garde-client-temoin");
    const t = plat(r.text);
    expect(r.subject).toBe("Votre demande à Axion-IA.com");
    expect(t).toContain("Bonjour Camille,");
    expect(t).toContain(
      "Dominique, collaborateur Axion-IA.com, a noté vous avoir appelée aujourd'hui à 14 h 20.",
    );
    expect(t).toContain("Rien reçu ? Dites-le-nous, nous vous rappelons.");
    expect(r.html).toContain("Je n&#x27;ai pas été appelée");
    expect(r.html).toContain(`href="${LIEN}"`);
  });

  it("n° 8 : message laissé, choix d'un moment", async () => {
    const r = await rendre("garde-client-message");
    const t = plat(r.text);
    expect(r.subject).toBe("Dominique a essayé de vous joindre");
    expect(t).toContain(
      "Dominique, collaborateur Axion-IA.com, a essayé de vous joindre et vous a laissé un message.",
    );
    expect(t).toContain(
      "Quand préférez-vous être rappelée ? Choisissez un moment, il suffit d'un clic.",
    );
    expect(t).toContain("Aucun message reçu ? Vous le dites depuis la même page.");
    expect(r.html).toContain("Choisir un moment");
  });

  it("collaboratrice : l'accord suit la charge", async () => {
    const r = await rendre("garde-client-temoin", {
      accordCollaborateur: "f",
      collaborateur: "Claire",
    });
    expect(plat(r.text)).toContain("Claire, collaboratrice Axion-IA.com, a noté");
  });

  it("n° 9 : accusé à la réception (texte validé, sans « réseau »)", async () => {
    const equipe = {
      prenom: "Dominique",
      accord: "m",
      informe: true,
      rappelSouhaite: false,
      depuis: "equipe-dominique-lyon-email",
      promesse: "aujourd'hui à 19 h",
      accordClient: "f",
    };
    const r = await renderEmailTemplate("contact-confirmed" as never, "fr", {
      prenom: "Camille",
      submissionId: "s1",
      equipe,
    });
    const t = plat(r.text);
    expect(r.subject).toBe("Votre demande est bien arrivée");
    expect(t).toContain("Bonjour Camille,");
    expect(t).toContain("Votre message à Axion-IA.com est bien arrivé.");
    expect(t).toContain("Vous serez appelée au plus tard aujourd'hui à 19 h.");
    expect(t).toContain("Personne ne vous a appelée à cette heure ? Répondez à cet e-mail.");
    expect(r.html).toContain("Écrire à Axion-IA.com");
  });

  it("n° 9 : sans promesse, plus de « réseau » dans l'accusé existant", async () => {
    const r = await renderEmailTemplate("contact-confirmed" as never, "fr", {
      prenom: "Camille",
      submissionId: "s1",
      equipe: {
        prenom: "Claire",
        accord: "f",
        informe: true,
        rappelSouhaite: false,
        depuis: "equipe-claire-lyon-email",
      },
    });
    expect(plat(r.text)).toContain("Claire, collaboratrice Axion-IA.com, en est informée.");
    expect(r.text.toLowerCase()).not.toContain("réseau");
  });

  it("n° 9 : une promesse mal formée est ignorée", async () => {
    const r = await renderEmailTemplate("contact-confirmed" as never, "fr", {
      prenom: "Camille",
      submissionId: "s1",
      equipe: {
        prenom: "Claire",
        informe: true,
        rappelSouhaite: false,
        depuis: "x",
        promesse: "<b>vite</b>",
      },
    });
    expect(r.subject).toBe("Axion-IA.com a bien reçu votre message");
  });
});

describe("e-mails du régime garde : règles de rédaction", () => {
  const TOUS = [...NOMS_APPORTEUR, ...NOMS_CLIENT];

  it.each(TOUS)(
    "%s : un seul bouton, pas de point d'exclamation, aucune formule de pression",
    async (nom) => {
      const r = await rendre(nom, { article: "7.3" });
      expect((r.html.match(/class="ax-cta/g) ?? []).length).toBeLessThanOrEqual(1);
      expect(r.html).toMatch(/ax-cta/);
      // Le pied commun du châssis donne l'adresse de la société (« Grenoble ») : retiré AVANT le contrôle.
      const pied = r.text.indexOf("AXION IA SAS ·");
      expect(pied).toBeGreaterThan(0);
      const corps = r.text.slice(0, pied);
      expect(corps).not.toContain("!");
      expect(formulesInterdites(`${r.subject}\n${corps}`)).toEqual([]);
      // Le bloc commun du châssis (signature, mention du lien) n'est pas notre texte : on contrôle le nôtre.
      const nôtre = corps.split(/Ce lien vous est personnel|Le parte/)[0] ?? corps;
      expect(nôtre).not.toMatch(/Axion-IA(?!\.com)/);
    },
  );

  it.each(NOMS_CLIENT)(
    "%s : jamais « apporteur », « réseau », « mise en relation », « garde » ni vérification",
    async (nom) => {
      const r = await rendre(nom);
      const tout =
        `${r.subject} ${r.text} ${r.html.replace(/<style[\s\S]*?<\/style>/g, "")}`.toLowerCase();
      for (const mot of [
        "apporteur",
        "réseau",
        "reseau",
        "mise en relation",
        "garde",
        "vérif",
        "verif",
      ]) {
        expect(tout).not.toContain(mot);
      }
    },
  );

  it("un lien client hors du site n'est jamais un bouton", async () => {
    const r = await rendre("garde-client-temoin", { lien: "https://evil.example/fr/demande/x" });
    expect(r.html).not.toContain("evil.example");
  });

  it("la charge n'est jamais crue : balises et retours à la ligne neutralisés", async () => {
    const r = await rendre("garde-collaborateur-rappel", {
      contact: "Camille\n<script>x</script>",
    });
    expect(r.html).not.toContain("<script>x");
  });
});
