// Tri des e-mails non rangés : fonctions pures, données fictives.
import { describe, expect, it } from "vitest";

import { normaliserEntetes } from "@/lib/commercial-application/reponse-entrante";
import {
  categoriser,
  classer,
  contientCodeOuLienDeConnexion,
  exclusionSansReseau,
  sansUrl,
  type MessageATrier,
} from "../classer";

const m = (plus: Partial<MessageATrier> = {}): MessageATrier => ({
  fromAddress: "alice@exemple-fictif.fr",
  subject: "Bonjour",
  summary: "Un message simple.",
  toAddress: "contact@axion-ia.com",
  ...plus,
});
const tri = (plus: Partial<MessageATrier> = {}, entetes: Record<string, unknown> | null = {}) =>
  classer(m(plus), entetes ? normaliserEntetes(entetes) : null);

const A_TRAITER = { garde: { rangement: null } };
const range = (rangement: string) => ({ garde: { rangement, extrait: null } });

describe("catégories : première règle vraie", () => {
  it.each([
    ["Ma candidature", "", "candidature"],
    ["Bonjour", "Vous trouverez mon CV", "candidature"],
    ["Recherche de stage", "", "candidature"],
    ["Contrat en alternance", "pour une formation", "candidature"],
    ["Proposition de partenariat", "et un devis", "partenaire-presse"],
    ["Demande d'interview", "", "partenaire-presse"],
    ["Demande de devis", "", "client-prospect"],
    ["Prendre rendez-vous", "", "client-prospect"],
    ["Bonjour", "Une question", "autre"],
    ["Avis de passage de La Poste", "", "autre"],
  ])("« %s » / « %s » → %s", (subject, summary, attendu) => {
    expect(categoriser(m({ subject, summary }), null).categorie).toBe(attendu);
  });

  it.each([
    [{ toAddress: "&quot;DPO&quot; &lt;dpo@axion-ia.com&gt;" }, null],
    [{ toAddress: "contact@axion-ia.com", ccAddress: "Handicap <handicap@axion-ia.com>" }, null],
    [{ toAddress: "handicap@axion-ia.fr" }, null],
    [{ toAddress: "accessibilite@axion-ia.com" }, null],
    [{}, { "Delivered-To": "dpo@axion-ia.com" }],
    [{}, { "X-Forwarded-To": "dpo@axion-ia.com" }],
    [{}, { "List-Id": "Dpo &lt;dpo.axion-ia.com&gt;" }],
    [{}, { Received: ["by x; Mon", "from a by b for &lt;handicap@axion-ia.com&gt;; Mon"] }],
  ])("dpo et handicap passent avant tout, sans objet ni extrait (%o)", (plus, entetes) => {
    const r = tri({ subject: "Ma candidature", ...plus }, entetes ?? {});
    expect(r).toMatchObject({ garde: { categorie: "dpo-handicap", objet: null, extrait: null } });
    expect((r as { garde: { destinataire: string } }).garde.destinataire).toMatch(
      /^(dpo|handicap|accessibilite)@axion-ia\.(com|fr)$/,
    );
  });

  it.each([
    { Received: "from a (envelope-from <dpo@axion-ia.com>) by b for <contact@axion-ia.com>; Mon" },
    { From: "dpo@axion-ia.com", "Reply-To": "dpo@axion-ia.com" },
    { "List-Id": "<dpo.axion-ia.com.exemple-fictif.fr>" },
    { Received: "from a by b for <dpo@axion-ia.com.exemple-fictif.fr>; Mon" },
  ])("une boîte réservée citée ailleurs que comme destinataire ne compte pas (%o)", (e) => {
    expect(categoriser(m(), normaliserEntetes(e)).categorie).toBe("autre");
  });

  it.each([
    ["ne-pas-repondre@exemple-fictif.fr", range("code-connexion")],
    ["contact@axion-ia.com", { exclu: "notre-domaine" }],
    ["pas une adresse", { exclu: "expediteur-illisible" }],
  ])(
    "adressé à dpo@ : gardé sans texte, même envoyé par « %s »",
    (fromAddress, sansBoiteReservee) => {
      const plus = { fromAddress, subject: "Code 482913" };
      for (const r of [
        tri({ ...plus, toAddress: "dpo@axion-ia.com" }, null),
        tri(plus, { "Delivered-To": "dpo@axion-ia.com", "Auto-Submitted": "auto-generated" }),
      ]) {
        expect(r).toMatchObject({
          garde: { categorie: "dpo-handicap", objet: null, extrait: null },
        });
        expect((r as { garde: { adresse: string } }).garde.adresse).toMatch(/^[^\s@]+@[^\s@]+$/);
      }
      expect(tri(plus)).toMatchObject(sansBoiteReservee);
    },
  );

  it("une adresse qui imite dpo@ n'en est pas une", () => {
    expect(categoriser(m({ toAddress: "dpo@axion-ia.com.exemple.fr" }), null).categorie).toBe(
      "autre",
    );
    expect(categoriser(m({ toAddress: "xdpo@axion-ia.com" }), null).categorie).toBe("autre");
  });
});

describe("exclusions", () => {
  it.each([
    ["contact@axion-ia.com", "notre-domaine"],
    ["noreply@exemple-fictif.fr", "robot"],
    ["ne-pas-repondre@exemple-fictif.fr", "robot"],
    ["alertes-no_reply@exemple-fictif.fr", "robot"],
    ["MAILER-DAEMON@exemple-fictif.fr", "robot"],
    ["pas une adresse", "expediteur-illisible"],
  ])("%s → %s", (fromAddress, raison) => {
    expect(exclusionSansReseau(m({ fromAddress }))).toBe(raison);
  });

  it("une personne n'est pas exclue, même avec « reply » dans son nom", () => {
    expect(exclusionSansReseau(m())).toBeNull();
    expect(exclusionSansReseau(m({ fromAddress: "replynoret@exemple-fictif.fr" }))).toBeNull();
  });

  it("une réponse automatique est un robot", () => {
    expect(tri({}, { "Auto-Submitted": "auto-replied" })).toMatchObject(
      range("message-automatique"),
    );
  });

  it.each([
    "Absence à la formation de jeudi",
    "Re: Absence de M. Martin",
    "Absence de réponse à mon devis",
    "Accusé de réception de votre convention signée",
  ])("l'objet seul n'exclut pas : « %s »", (subject) => {
    expect(tri({ subject })).toMatchObject(A_TRAITER);
    expect(tri({ subject }, { "Auto-Submitted": "no" })).toMatchObject(A_TRAITER);
    expect(tri({ subject }, { "Auto-Submitted": "auto-replied" })).toMatchObject(
      range("message-automatique"),
    );
  });

  it.each([
    { "List-Unsubscribe": "<mailto:x@exemple-fictif.fr>" },
    { "List-Id": "<liste.exemple-fictif.fr>" },
    { Precedence: "bulk" },
    { "Auto-Submitted": "auto-generated" },
  ])("dpo, handicap et accessibilité ne sont jamais exclus par leurs en-têtes (%o)", (e) => {
    for (const qui of ["dpo", "handicap", "accessibilite"]) {
      expect(tri({ toAddress: `${qui}@axion-ia.com` }, e)).toMatchObject({
        garde: { categorie: "dpo-handicap", objet: null, extrait: null },
      });
    }
  });

  it.each([
    { "List-Id": "Contact <contact.axion-ia.com>" },
    { "List-Id": "&lt;contact.axion-ia.fr&gt;" },
    {
      "List-Id": "<contact.axion-ia.com>",
      Precedence: "list",
      "List-Unsubscribe": "<mailto:contact+sortir@axion-ia.com>, <https://axion-ia.com/sortir>",
    },
  ])("les marques de liste de notre propre domaine sont ignorées (%o)", (e) => {
    expect(tri({}, e)).toMatchObject(A_TRAITER);
  });

  it.each([
    { "List-Id": "<contact.axion-ia.com.exemple-fictif.fr>" },
    { "List-Id": "<liste.faux-axion-ia.com>" },
    { "List-Id": "axion-ia.com <liste.exemple-fictif.fr>" },
    {
      "List-Id": "<contact.axion-ia.com>",
      "List-Unsubscribe": "<https://exemple-fictif.fr/?a=@axion-ia.com>",
    },
  ])("une lettre d'un tiers reste une lettre (%o)", (e) => {
    expect(tri({}, e)).toMatchObject(range("lettre-information"));
  });

  it.each([
    { "List-Unsubscribe": "<mailto:x@exemple-fictif.fr>" },
    { "List-Id": "<liste.exemple-fictif.fr>" },
    { Precedence: "bulk" },
  ])("newsletter %o : rangée, sauf « Re : » et candidature", (e) => {
    expect(tri({ subject: "Nos nouveautés" }, e)).toMatchObject(range("lettre-information"));
    expect(tri({ subject: "Re: notre échange" }, e)).toMatchObject(A_TRAITER);
    expect(tri({ subject: "Ma candidature" }, e)).toMatchObject({
      garde: { categorie: "candidature" },
    });
  });
});

describe("codes et liens de connexion", () => {
  it.each([
    "Votre code de vérification : 482913",
    "482913 est votre code",
    "Code : 48 29 13",
    "Your verification code is G-482913",
    "Réinitialisez votre mot de passe",
    "Votre lien de connexion",
    "Voici le mot de passe : Azerty!9",
    "Cliquez https://exemple-fictif.fr/login?token=abc",
    "Votre code d&#39;accès : AB12-CD34",
  ])("reconnu : %s", (t) => expect(contientCodeOuLienDeConnexion(t)).toBe(true));

  it.each([
    "Mon code postal est 69003",
    "Notre code APE 6201Z",
    "Le code du travail 2026",
    "Un devis de 4800 euros",
    "Pouvez-vous me rappeler au 04 00 00 00 00 ?",
  ])("non reconnu : %s", (t) => expect(contientCodeOuLienDeConnexion(t)).toBe(false));

  it("humain : gardé sans objet ni extrait ; automate : rangé sans texte", () => {
    const plus = { subject: "Code 482913", summary: "Votre code est 482913" };
    expect(tri(plus)).toMatchObject({ garde: { objet: null, extrait: null } });
    expect(JSON.stringify(tri(plus))).not.toContain("482913");
    expect(exclusionSansReseau(m({ ...plus, fromAddress: "noreply@exemple-fictif.fr" }))).toBe(
      "code-connexion",
    );
    expect(tri(plus, { "Auto-Submitted": "auto-generated" })).toMatchObject({
      garde: { rangement: "code-connexion", objet: null, extrait: null },
    });
  });
});

describe("caractères refusés par la base", () => {
  it.each(["\u0000", "\ud800", "\udc00", "\u0001"])(
    "retirés de l'adresse et du destinataire (%j)",
    (c) => {
      const r = tri({
        fromAddress: `ali${c}ce@exemple-fictif.fr`,
        toAddress: `con${c}tact@axion-ia.com`,
      });
      expect(r).toMatchObject({
        garde: { adresse: "alice@exemple-fictif.fr", destinataire: "contact@axion-ia.com" },
      });
    },
  );
});

describe("textes gardés", () => {
  it.each([
    "voir https://exemple-fictif.fr/a?b=c ici",
    "voir www.exemple-fictif.fr/a ici",
    "voir exemple-fictif.fr/a/b ici",
    "voir h\u200bttps://exemple-fictif.fr/a ici",
    "voir https&#58;//exemple-fictif.fr/a ici",
    "voir https:&#x2F;&#x2F;exemple-fictif.fr/a ici",
  ])("toute URL est retirée : %s", (t) => {
    expect(sansUrl(t)).toBe("voir [lien retiré] ici");
  });

  it("objet, extrait et nom : sans URL, extrait de 300 caractères au plus", () => {
    const r = tri({
      subject: "Question https://exemple-fictif.fr/x",
      summary: `Voir https://exemple-fictif.fr/x ${"mot ".repeat(200)}`,
      sender: "Alice Fictive",
    });
    expect(r).toMatchObject({
      garde: { objet: "Question [lien retiré]", nom: "Alice Fictive" },
    });
    const extrait = (r as { garde: { extrait: string } }).garde.extrait;
    expect(extrait.length).toBeLessThanOrEqual(300);
    expect(extrait).not.toContain("exemple-fictif.fr");
  });

  it("sans objet : null, comme la colonne le demande", () => {
    expect(tri({ subject: "" })).toMatchObject({ garde: { objet: null } });
  });

  it("le nom vient de l'adresse affichée ; une adresse n'est pas un nom", () => {
    expect(tri({ fromAddress: "&quot;Bruno F.&quot; &lt;b@exemple-fictif.fr&gt;" })).toMatchObject({
      garde: { nom: "Bruno F.", adresse: "b@exemple-fictif.fr" },
    });
    expect(tri({ sender: "alice@exemple-fictif.fr" })).toMatchObject({ garde: { nom: null } });
  });
});

describe("rapports de messagerie (DMARC, TLS)", () => {
  const OBJET = "Report Domain: axion-ia.com Submitter: exemple-fictif.fr Report-ID: 42";
  const rapport = { subject: OBJET, toAddress: "dmarc@axion-ia.com" };

  it("objet et boîte dmarc@ : message automatique", () => {
    expect(tri(rapport)).toMatchObject(range("rapport-automatique"));
    expect(tri({ ...rapport, subject: `DMARC Aggregate ${OBJET}` })).toMatchObject(
      range("rapport-automatique"),
    );
  });

  it("en-têtes illisibles : une copie cachée ne se verrait pas, inscrit sans texte", () => {
    expect(tri(rapport, null)).toMatchObject({ garde: { objet: null, extrait: null } });
  });

  it.each([
    ["objet seul", { subject: OBJET }],
    ["boîte seule", { toAddress: "dmarc@axion-ia.com" }],
    ["réponse", { ...rapport, subject: `Re: ${OBJET}` }],
    ["autre domaine", { subject: OBJET, toAddress: "dmarc@exemple-fictif.fr" }],
    ["boîte réservée en copie", { ...rapport, ccAddress: "dpo@axion-ia.com" }],
  ])("%s : gardé", (_cas, champs) => {
    expect(tri(champs)).toMatchObject(A_TRAITER);
  });
});
