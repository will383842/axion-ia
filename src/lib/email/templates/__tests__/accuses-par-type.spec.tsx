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

const ATTENDUS: Record<string, readonly [string, string, string, string]> = {
  // type : [objet fr, phrase d'ouverture fr, objet en, phrase d'ouverture en]
  journee_ia: [
    "Votre demande de Journée IA est bien reçue",
    "votre demande de Journée IA.",
    "Your AI Day request has been received",
    "your AI Day request.",
  ],
  audit: [
    "Votre demande d'audit IA est bien reçue",
    "votre demande d'audit IA.",
    "Your AI audit request has been received",
    "your AI audit request.",
  ],
  implementation: [
    "Demande de mise en place bien reçue",
    "votre demande de mise en place de l'IA dans votre entreprise.",
    "Your integration request has been received",
    "your request to integrate AI into your business.",
  ],
  formation: [
    "Votre demande de formation est bien reçue",
    "votre demande de formation.",
    "Your training request has been received",
    "your training request.",
  ],
  un_a_un: [
    "Votre demande de coaching est bien reçue",
    "votre demande de coaching individuel.",
    "Your coaching request has been received",
    "your one-to-one coaching request.",
  ],
  devis: [
    "Votre demande de devis est bien reçue",
    "votre demande de devis.",
    "Your quote request has been received",
    "your quote request.",
  ],
  partenariat: [
    "Votre proposition est bien reçue",
    "votre proposition de partenariat.",
    "Your proposal has been received",
    "your partnership proposal.",
  ],
  presse: [
    "Votre demande presse est bien reçue",
    "votre demande presse.",
    "Your press request has been received",
    "your press request.",
  ],
  recrutement: [
    "Votre candidature est bien reçue",
    "votre candidature.",
    "Your application has been received",
    "your application.",
  ],
  speaker: [
    "Votre invitation est bien reçue",
    "votre invitation à intervenir lors de votre événement.",
    "Your invitation has been received",
    "your invitation to speak at your event.",
  ],
  investisseur: [
    "Votre prise de contact est bien reçue",
    "votre message au sujet d'un investissement ou d'un rapprochement.",
    "Your message has been received",
    "your message about an investment or a merger.",
  ],
  support_client: [
    "Votre demande d'assistance est bien reçue",
    "votre demande d'assistance.",
    "Your support request has been received",
    "your support request.",
  ],
  autre: [
    "Votre message est bien reçu",
    "votre message.",
    "Your message has been received",
    "your message.",
  ],
  general: [
    "Votre demande est bien reçue",
    "votre demande.",
    "Your request has been received",
    "your request, thank you.",
  ],
};

describe("1. les 13 types et le repli, en fr et en en", () => {
  it("la table couvre tous les types du formulaire", () => {
    expect(Object.keys(ATTENDUS).sort()).toEqual([...UNIFIED_CONTACT_TYPES, "general"].sort());
  });

  for (const [type, [objetFr, phraseFr, objetEn, phraseEn]] of Object.entries(ATTENDUS)) {
    it(type, async () => {
      const gabarit = gabaritDe(type);
      const fr = await rendre(gabarit, "fr", { ...BASE, type });
      expect(fr.subject).toBe(objetFr);
      expect(fr.ouverture).toEqual([`Bonjour Monsieur Dupont, nous avons bien reçu ${phraseFr}`]);
      const en = await rendre(gabarit, "en", { ...BASE, type });
      expect(en.subject).toBe(objetEn);
      expect(en.ouverture).toEqual([`Hello Mr Dupont, we have received ${phraseEn}`]);
    });
  }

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
