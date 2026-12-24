// @vitest-environment node
// Fiche L1 — un accusé de réception qui parle de LA demande de la personne, sans délai ni valeur
// technique. Les variantes `equipe`, `garde` et `appel` ne changent pas.
import { describe, expect, it } from "vitest";

import { UNIFIED_CONTACT_TYPES } from "@/lib/schemas/unified-contact-schema";
import { getFormationsV2 } from "../../../../content/formations/catalog-v2";
import { EMAIL_SIGNATURE } from "../../legal-footer";
import { renderEmailTemplate } from "../index";
import {
  DELAI_EN_DUR,
  blocsPresents,
  corpsParagraphes,
  ouvertureParagraphes,
  preEnTete,
} from "./regles-chassis";

const GABARITS = {
  audit: "audit-confirmed",
  implementation: "implementation-confirmed",
  devis: "quote-request-received",
} as const;
type Gabarit = (typeof GABARITS)[keyof typeof GABARITS] | "contact-confirmed";
const gabaritDe = (type: string): Gabarit =>
  GABARITS[type as keyof typeof GABARITS] ?? "contact-confirmed";

const BASE = {
  contactName: "Camille Dupont",
  civilite: "monsieur",
  nomFamille: "Dupont",
  submissionId: "11111111-2222-4333-8444-555555555555",
  companyName: "Société Zzz",
  size: "ZZTAILLE",
  industry: "ZZSECTEUR",
  budget: "ZZBUDGET",
};

async function rendre(gabarit: Gabarit, locale: "fr" | "en", payload: Record<string, unknown>) {
  const r = await renderEmailTemplate(gabarit, locale, payload);
  const ouverture = ouvertureParagraphes(r.html);
  const corps = corpsParagraphes(r.html);
  return {
    ...r,
    ouverture,
    corps,
    tout: [r.subject, preEnTete(r.html) ?? "", ...ouverture, ...corps].join("\n"),
    bouton: /(?:→|-->)?\s*→\s*(\S+)/.exec(r.text)?.[1] ?? null,
  };
}

const ATTENDUS: Record<
  string,
  readonly [string, string, string, string, string, string, string, string]
> = {
  // type : [objet fr, ouverture fr, pré-en-tête fr, suite fr, objet en, ouverture en, pré-en-tête en, suite en]
  journee_ia: [
    "Votre demande de Journée IA est bien reçue",
    "votre demande de Journée IA.",
    "Un premier échange, puis nous choisissons la date avec vous.",
    "Nous revenons vers vous pour un premier échange : votre activité, vos outils et ce que vous voulez améliorer. Nous choisissons ensuite la date avec vous.",
    "Your AI Day request has been received",
    "your AI Day request.",
    "A first conversation, then we choose the date together.",
    "We will get back to you for a first conversation: your business, your tools and what you want to improve. We then choose the date with you.",
  ],
  audit: [
    "Votre demande d'audit IA est bien reçue",
    "votre demande d'audit IA.",
    "Un premier échange pour cadrer l'audit : activité, outils, priorités.",
    "Nous allons vous contacter pour un premier échange : votre activité, vos outils et ce qui vous prend du temps. C'est à partir de cet échange que nous vous proposons le périmètre de l'audit et un devis.",
    "Your AI audit request has been received",
    "your AI audit request.",
    "A first conversation to scope the audit: business, tools, priorities.",
    "We will contact you for a first conversation: your business, your tools and what takes up your time. From that conversation we propose the scope of the audit and a quote.",
  ],
  implementation: [
    "Demande de mise en place bien reçue",
    "votre demande de mise en place de l'IA dans votre entreprise.",
    "Un premier échange pour comprendre votre besoin, avant toute proposition.",
    "Nous allons vous contacter pour un premier échange : vos outils, vos données et ce que vous voulez automatiser. Nous vous proposons ensuite une solution et un devis, et nous nous occupons de la mise en place.",
    "Your integration request has been received",
    "your request to integrate AI into your business.",
    "A first conversation to understand your needs, before any proposal.",
    "We will contact you for a first conversation: your tools, your data and what you want to automate. We then propose a solution and a quote, and we take care of the set-up.",
  ],
  formation: [
    "Votre demande de formation est bien reçue",
    "votre demande de formation.",
    "Un premier échange pour adapter la formation à votre équipe.",
    "Nous allons vous contacter pour un premier échange : votre équipe, ce qu'elle fait aujourd'hui et ce que vous attendez de la formation. C'est à partir de cet échange que nous vous proposons un programme, des dates et un devis.",
    "Your training request has been received",
    "your training request.",
    "A first conversation to tailor the training to your team.",
    "We will contact you for a first conversation: your team, how it works today and what you expect from the training. From that conversation we propose a programme, dates and a quote.",
  ],
  un_a_un: [
    "Votre demande de coaching est bien reçue",
    "votre demande de coaching individuel.",
    "Un premier échange pour définir ce que vous voulez travailler.",
    "Nous allons vous contacter pour un premier échange : vos outils, vos priorités et ce que vous voulez obtenir. Nous vous proposons ensuite un format et des dates.",
    "Your coaching request has been received",
    "your one-to-one coaching request.",
    "A first conversation to define what you want to work on.",
    "We will contact you for a first conversation: your tools, your priorities and what you want to achieve. We then propose a format and dates.",
  ],
  devis: [
    "Votre demande de devis est bien reçue",
    "votre demande de devis.",
    "Un premier échange d'abord, pour chiffrer juste.",
    "Avant de chiffrer, nous vous contactons pour un premier échange : ce que vous voulez obtenir, vos contraintes et votre calendrier. Le devis suit cet échange.",
    "Your quote request has been received",
    "your quote request.",
    "A first conversation, so the quote is accurate.",
    "Before quoting, we will contact you for a first conversation: what you want to achieve, your constraints and your timeline. The quote follows that conversation.",
  ],
  partenariat: [
    "Votre proposition est bien reçue",
    "votre proposition de partenariat.",
    "Nous l'étudions, puis nous revenons vers vous pour en parler.",
    "Nous l'étudions pour voir comment elle s'articule avec ce que nous faisons pour nos clients, puis nous revenons vers vous pour en parler.",
    "Your proposal has been received",
    "your partnership proposal.",
    "We are reviewing it and will get back to you to discuss it.",
    "We are reviewing how it fits with what we do for our clients, and will get back to you to discuss it.",
  ],
  presse: [
    "Votre demande presse est bien reçue",
    "votre demande presse.",
    "Nous revenons vers vous pour convenir du format.",
    "Nous revenons vers vous pour convenir du format : interview, informations ou visuels. Si votre sujet a une date de bouclage, indiquez-la-nous : nous en tiendrons compte.",
    "Your press request has been received",
    "your press request.",
    "We will get back to you to agree on the format.",
    "We will get back to you to agree on the format: interview, information or visuals. If your piece has a deadline, let us know and we will take it into account.",
  ],
  recrutement: [
    "Votre candidature est bien reçue",
    "votre candidature.",
    "Elle est enregistrée ; nous vous recontactons si un besoin correspond.",
    "Elle est lue par notre équipe. Si un besoin correspond à votre profil, nous vous recontactons pour en parler.",
    "Your application has been received",
    "your application.",
    "It is on file; we will contact you if a need matches your profile.",
    "Our team reads it. If a need matches your profile, we will contact you to talk about it.",
  ],
  speaker: [
    "Votre invitation est bien reçue",
    "votre invitation à intervenir lors de votre événement.",
    "Nous regardons la date, le public et le format de votre événement.",
    "Nous regardons la date, le public et le format proposés, puis nous revenons vers vous pour en parler. Si certains éléments manquent encore (date, lieu, durée, public attendu), vous pouvez nous les transmettre.",
    "Your invitation has been received",
    "your invitation to speak at your event.",
    "We are looking at the date, audience and format of your event.",
    "We are looking at the proposed date, audience and format, and will get back to you to discuss it. If some details are still missing (date, venue, length, expected audience), feel free to send them to us.",
  ],
  investisseur: [
    "Votre prise de contact est bien reçue",
    "votre message au sujet d'un investissement ou d'un rapprochement.",
    "Votre message est transmis à notre fondateur, qui le lit personnellement.",
    "Il est transmis à notre fondateur, qui le lit personnellement. S'il y a lieu d'aller plus loin, il revient vers vous pour convenir d'un échange.",
    "Your message has been received",
    "your message about an investment or a merger.",
    "Your message goes to our founder, who reads it personally.",
    "It goes to our founder, who reads it personally. If there is a case for going further, he will get back to you to arrange a conversation.",
  ],
  support_client: [
    "Votre demande d'assistance est bien reçue",
    "votre demande d'assistance.",
    "Notre équipe la lit, puis revient vers vous.",
    "Notre équipe la lit et revient vers vous pour la résoudre. Si un élément nouveau apparaît d'ici là (message d'erreur, capture d'écran), vous pouvez nous l'envoyer en répondant à cet e-mail.",
    "Your support request has been received",
    "your support request.",
    "Our team reads it, then gets back to you.",
    "Our team reads it and will get back to you to resolve it. If anything new comes up in the meantime (error message, screenshot), you can send it by replying to this email.",
  ],
  autre: [
    "Votre message est bien reçu",
    "votre message.",
    "Il est lu par notre équipe, qui revient vers vous.",
    "Il est lu par notre équipe, et nous revenons vers vous.",
    "Your message has been received",
    "your message.",
    "Our team reads it and will get back to you.",
    "Our team reads it, and we will get back to you.",
  ],
  general: [
    "Votre demande est bien reçue",
    "votre demande.",
    "Elle est lue par notre équipe, qui revient vers vous.",
    "Elle est lue par notre équipe, et nous revenons vers vous.",
    "Your request has been received",
    "your request, thank you.",
    "Our team reads it and will get back to you.",
    "Our team reads it, and we will get back to you.",
  ],
};

describe("1. les 13 types et le repli, en fr et en en", () => {
  it("la table couvre tous les types du formulaire", () => {
    expect(Object.keys(ATTENDUS).sort()).toEqual([...UNIFIED_CONTACT_TYPES, "general"].sort());
  });

  for (const [type, attendu] of Object.entries(ATTENDUS)) {
    const [objetFr, phraseFr, preFr, suiteFr, objetEn, phraseEn, preEn, suiteEn] = attendu;
    it(type, async () => {
      const gabarit = gabaritDe(type);
      const fr = await rendre(gabarit, "fr", { ...BASE, type });
      expect(fr.subject).toBe(objetFr);
      expect(fr.ouverture).toEqual([`Bonjour Monsieur Dupont, nous avons bien reçu ${phraseFr}`]);
      expect(preEnTete(fr.html)).toBe(preFr);
      expect(fr.corps[0]).toBe(suiteFr);
      const en = await rendre(gabarit, "en", { ...BASE, type });
      expect(en.subject).toBe(objetEn);
      expect(en.ouverture).toEqual([`Hello Mr Dupont, we have received ${phraseEn}`]);
      expect(preEnTete(en.html)).toBe(preEn);
      expect(en.corps[0]).toBe(suiteEn);
    });
  }

  it("support et recrutement : ni dossier, ni autres candidatures", async () => {
    const interdits = [
      "rattachée à votre dossier",
      "autres candidatures",
      "attached to your file",
      "other applications",
    ];
    for (const type of ["support_client", "recrutement"]) {
      for (const locale of ["fr", "en"] as const) {
        const r = await rendre("contact-confirmed", locale, { ...BASE, type });
        for (const interdit of interdits) {
          expect(r.tout, `${type} ${locale}`).not.toContain(interdit);
        }
      }
    }
  });

  it("chaque type a sa propre suite", async () => {
    for (const locale of ["fr", "en"] as const) {
      const suites = await Promise.all(
        Object.keys(ATTENDUS).map(
          async (type) => (await rendre(gabaritDe(type), locale, { ...BASE, type })).corps[0] ?? "",
        ),
      );
      // « autre » et le repli général disent presque la même chose, mais pas la même phrase.
      expect(new Set(suites.slice(0, -1)).size).toBe(suites.length - 1);
    }
  });

  it("le libellé du catalogue rappelle la demande", async () => {
    const f = getFormationsV2()[0]!;
    const formation = await rendre("contact-confirmed", "fr", {
      ...BASE,
      type: "formation",
      subType: f.slugFr,
    });
    expect(formation.ouverture[0]).toContain(`formation « ${f.titreFr} ».`.replace(/\s+/g, " "));
    const mise = await rendre("implementation-confirmed", "fr", {
      ...BASE,
      type: "implementation",
      subType: "agents",
    });
    expect(mise.ouverture[0]).toContain("entreprise (« Assistants IA qui agissent »).");
  });
});

describe("2. et 3. une valeur piégée n'est jamais recopiée", () => {
  const PIEGE = "<b>ZZPIEGE</b>";

  it("type inconnu ou piégé : variante « général »", async () => {
    for (const type of [PIEGE, "ZZPIEGE", "toString", undefined, 12]) {
      const r = await rendre("contact-confirmed", "fr", { ...BASE, type });
      expect(r.subject).toBe("Votre demande est bien reçue");
      expect(r.html + r.text).not.toContain("ZZPIEGE");
    }
  });

  it("`subType` piégé : absent des quatre gabarits", async () => {
    for (const type of UNIFIED_CONTACT_TYPES) {
      const r = await rendre(gabaritDe(type), "fr", {
        ...BASE,
        type,
        subType: PIEGE,
        auditType: PIEGE,
        implType: PIEGE,
      });
      expect(r.html + r.text + r.subject, type).not.toContain("ZZPIEGE");
    }
  });
});

describe("4. ni délai, ni identifiant, ni taille, ni secteur, ni entreprise", () => {
  for (const locale of ["fr", "en"] as const) {
    it(locale, async () => {
      for (const type of UNIFIED_CONTACT_TYPES) {
        const r = await rendre(gabaritDe(type), locale, { ...BASE, type });
        expect(r.tout, type).not.toMatch(DELAI_EN_DUR);
        expect(r.html + r.text, type).not.toMatch(
          /11111111-2222|ZZTAILLE|ZZSECTEUR|ZZBUDGET|Société Zzz|Référence|Reference:/,
        );
      }
    });
  }
});

describe("5. `equipe`, `garde` et `appel` : rendu identique à avant", () => {
  const EQUIPE = {
    prenom: "Marie",
    accord: "f",
    informe: true,
    rappelSouhaite: true,
    depuis: "equipe-marie-lyon-email",
  };
  const vu = async (extra: Record<string, unknown>) => {
    const r = await rendre("contact-confirmed", "fr", {
      ...BASE,
      type: "formation",
      submissionId: "demo-0000",
      ...extra,
    });
    return {
      objet: r.subject,
      preEnTete: preEnTete(r.html),
      ouverture: r.ouverture,
      corps: r.corps,
      bouton: r.bouton,
    };
  };

  it("equipe", async () => {
    expect(await vu({ equipe: EQUIPE })).toMatchInlineSnapshot(`
      {
        "bouton": "https://axion-ia.com/fr/appel?depuis=equipe-marie-lyon-email",
        "corps": [
          "Bonjour Monsieur Dupont,",
          "Axion-IA.com a bien reçu votre message et vous répond. Marie, collaboratrice Axion-IA.com, en est informée.",
          "Vous avez indiqué souhaiter, si possible, être rappelé par Marie : Marie est informée de votre souhait. Axion-IA.com vous rappelle.",
          "Référence : demo-0000",
          "Si vous ne voyez pas notre réponse, vérifiez vos indésirables.",
          "Une simple question ? Répondez à cet e-mail.",
          "Si vous n'êtes pas à l'origine de ce message, ignorez-le ou répondez-nous : nous effaçons vos données.",
        ],
        "objet": "Axion-IA.com a bien reçu votre message",
        "ouverture": [],
        "preEnTete": "Message bien reçu — la référence de votre demande est dans le message.",
      }
    `);
  });

  it("garde", async () => {
    expect(await vu({ equipe: { ...EQUIPE, promesse: "aujourd'hui à 19 h", accordClient: "f" } }))
      .toMatchInlineSnapshot(`
      {
        "bouton": "https://axion-ia.com/fr/contact?depuis=equipe-marie-lyon-email",
        "corps": [
          "Bonjour Monsieur Dupont,",
          "Votre message à Axion-IA.com est bien arrivé.",
          "Vous êtes rappelé aujourd'hui.",
          "Personne ne vous a rappelée ? Répondez à cet e-mail.",
        ],
        "objet": "Votre demande est bien arrivée",
        "ouverture": [],
        "preEnTete": "Message bien reçu — la référence de votre demande est dans le message.",
      }
    `);
  });

  it("appel", async () => {
    expect(await vu({ appel: { v: 1, offreOuverte: true, prenom: "Marie", promesse: "18 h" } }))
      .toMatchInlineSnapshot(`
      {
        "bouton": null,
        "corps": [
          "Votre demande est bien arrivée. Marie, collaborateur d'Axion-IA.com, ou notre équipe vous contacte d'ici 18 h. Vous pouvez aussi répondre à cet e-mail.",
          "Référence : demo-0000",
          "Si vous ne voyez pas notre réponse, vérifiez vos indésirables.",
          "Si vous n'êtes pas à l'origine de ce message, ignorez-le ou répondez-nous : nous effaçons vos données.",
        ],
        "objet": "Votre demande est bien arrivée",
        "ouverture": [],
        "preEnTete": "Message bien reçu — la référence de votre demande est dans le message.",
      }
    `);
  });
});

describe("6. ancienne charge (`contactName` seul)", () => {
  it("salue « Bonjour, » dans les quatre gabarits", async () => {
    for (const gabarit of ["contact-confirmed", ...Object.values(GABARITS)] as const) {
      const r = await rendre(gabarit, "fr", {
        contactName: "Camille Dupont",
        submissionId: "demo-0000",
      });
      expect(r.ouverture[0], gabarit).toMatch(/^Bonjour, nous avons bien reçu /);
      expect(r.text).not.toContain("Camille");
    }
  });
});

describe("7. bouton et signature, gabarit par gabarit", () => {
  const signature = (html: string) => /data-bloc="signature"[\s\S]*?<\/p>/.exec(html)?.[0] ?? "";

  it("contact-confirmed : « Réserver un appel » avec sa provenance, signé par l'équipe", async () => {
    for (const type of UNIFIED_CONTACT_TYPES) {
      const r = await rendre("contact-confirmed", "fr", { ...BASE, type });
      expect(r.text).toContain("Réserver un appel");
      expect(r.bouton).toMatch(/\/fr\/appel\?depuis=email-contact$/);
      expect(signature(r.html)).toContain("L&#x27;équipe Axion-IA.com");
    }
  });

  it("audit : bouton méthode, signé par le fondateur", async () => {
    const r = await rendre("audit-confirmed", "fr", BASE);
    expect(r.bouton).toMatch(/\/fr\/methodologie$/);
    expect(signature(r.html)).toContain(EMAIL_SIGNATURE.fullName);
  });

  it("mise en place : bouton inchangé, signé par le fondateur", async () => {
    const r = await rendre("implementation-confirmed", "fr", BASE);
    expect(r.bouton).toMatch(/\/fr\/methodologie$/);
    expect(signature(r.html)).toContain(EMAIL_SIGNATURE.fullName);
  });

  it("devis : plus de bouton, signé par l'équipe", async () => {
    const r = await rendre("quote-request-received", "fr", BASE);
    expect(blocsPresents(r.html)).not.toContain("action");
    expect(signature(r.html)).toContain("L&#x27;équipe Axion-IA.com");
  });
});
