/**
 * Le jeton d'émargement ne doit JAMAIS sortir vers Sentry.
 *
 * Un jeton d'émargement reste valable jusqu'à la fin de session + 48 h. Le
 * laisser partir chez un sous-traitant hors UE, c'est lui offrir la capacité de
 * signer une feuille de présence à la place d'un stagiaire — et c'est un
 * transfert de données non prévu au registre.
 *
 * Il échappait aux DEUX filtres existants : il n'est pas hexadécimal
 * (`HEX_TOKEN_RE`) et n'a que deux segments, pas trois (`JWT_RE`). Et surtout, il
 * vit dans le CHEMIN de l'URL — que le scrubber ne touchait pas du tout.
 */

import { describe, it, expect } from "vitest";

import { jetonQuestionnaire } from "@/server/visio/questionnaire-en-ligne/jeton";
import {
  corpsAIgnorer,
  estRouteARequeteSecrete,
  piiScrubBeforeSend,
  piiScrubBeforeSendTransaction,
} from "@/lib/observability/sentry-pii-scrub";

/** Forme réelle d'un jeton `magic-token.ts` : base64url, deux segments. */
const JETON =
  "eyJzY29wZSI6ImVtYXJnZW1lbnQiLCJyZXNvdXJjZUlkIjoiYWJjIn0.KJ8sd7fKJHsdf87sdfKJHSDF87sdfkjh";
const URL_SIGNATURE = `https://axion-ia.com/fr/portail/emarger/${JETON}`;

describe("piiScrubBeforeSend — jeton dans le chemin", () => {
  it("🔴 masque le jeton d'émargement dans `request.url`", () => {
    const nettoye = piiScrubBeforeSend({ request: { url: URL_SIGNATURE } } as never);
    expect(nettoye?.request?.url).not.toContain(JETON);
    expect(nettoye?.request?.url).toContain("[TOKEN]");
  });

  it("garde la route lisible — un débogage sans route ne sert à rien", () => {
    const nettoye = piiScrubBeforeSend({ request: { url: URL_SIGNATURE } } as never);
    expect(nettoye?.request?.url).toContain("/portail/emarger/");
  });

  it.each([
    ["annulation de réservation", `https://axion-ia.com/fr/booking/${JETON}/cancel`],
    ["vérification d'attestation", `https://axion-ia.com/fr/verifier-attestation/${JETON}`],
    ["accès portail", `https://axion-ia.com/fr/portail/acces/${JETON}`],
  ])("masque aussi le jeton de %s", (_, url) => {
    const nettoye = piiScrubBeforeSend({ request: { url } } as never);
    expect(nettoye?.request?.url).not.toContain(JETON);
  });

  it("masque un jeton apparaissant dans un message d'exception", () => {
    const nettoye = piiScrubBeforeSend({
      exception: { values: [{ value: `Échec pour le jeton ${JETON}` }] },
    } as never);
    expect(nettoye?.exception?.values?.[0]?.value).not.toContain(JETON);
  });

  it("masque le jeton de confirmation de présence (/portail/presence/)", () => {
    const url = `https://axion-ia.com/fr/portail/presence/abc.def`;
    const nettoye = piiScrubBeforeSend({ request: { url } } as never);
    expect(nettoye?.request?.url).toBe("https://axion-ia.com/fr/portail/presence/[TOKEN]");
  });

  it("⭐ masque même un jeton TROP COURT pour la regex — c'est le rôle du masquage par route", () => {
    // Les deux gardes sont complémentaires, et ce test rend la seconde
    // nécessaire : `MAGIC_TOKEN_RE` exige 20 caractères par segment pour ne pas
    // mordre sur du texte ordinaire contenant un point. Un format de jeton plus
    // court passerait donc entre ses mailles — mais pas entre celles du
    // masquage par route, qui ne regarde pas la forme du segment.
    const court = "abc.def";
    const url = `https://axion-ia.com/fr/portail/emarger/${court}`;
    const nettoye = piiScrubBeforeSend({ request: { url } } as never);
    expect(nettoye?.request?.url).toBe("https://axion-ia.com/fr/portail/emarger/[TOKEN]");
  });

  it("🔴 masque le jeton dans `contexts.trace.data['http.target']`", () => {
    // Sentry pour Next y recopie le CHEMIN BRUT de la requête. La docstring du
    // module annonçait `contexts` comme nettoyé ; il ne l'était pas, ni dans les
    // erreurs ni dans les transactions. Le jeton partait donc malgré le
    // nettoyage de `request.url`.
    const nettoye = piiScrubBeforeSend({
      contexts: { trace: { data: { "http.target": `/fr/portail/emarger/${JETON}` } } },
    } as never);
    const cible = (nettoye?.contexts?.["trace"] as { data?: Record<string, unknown> } | undefined)
      ?.data?.["http.target"];
    expect(String(cible)).not.toContain(JETON);
    expect(String(cible)).toContain("[TOKEN]");
  });

  it("n'abîme pas une URL sans secret", () => {
    const url = "https://axion-ia.com/fr/formations/bien-demarrer-avec-l-ia";
    expect(piiScrubBeforeSend({ request: { url } } as never)?.request?.url).toBe(url);
  });
});

describe("piiScrubBeforeSendTransaction — le hook qui manquait", () => {
  it("🔴 masque le jeton d'une TRANSACTION, sans qu'aucune erreur ne survienne", () => {
    // `beforeSend` ne couvre que les erreurs. Avec un échantillonnage de
    // performance actif, le jeton partait sur une requête parfaitement normale.
    const nettoye = piiScrubBeforeSendTransaction({
      transaction: `/fr/portail/emarger/${JETON}`,
      request: { url: URL_SIGNATURE },
    } as never);

    expect(nettoye?.request?.url).not.toContain(JETON);
    expect(nettoye?.transaction).not.toContain(JETON);
    expect(nettoye?.transaction).toContain("[TOKEN]");
  });

  it("masque aussi `http.target` sur une TRANSACTION", () => {
    const nettoye = piiScrubBeforeSendTransaction({
      contexts: { trace: { data: { "http.target": `/fr/portail/emarger/${JETON}` } } },
    } as never);
    const cible = (nettoye?.contexts?.["trace"] as { data?: Record<string, unknown> } | undefined)
      ?.data?.["http.target"];
    expect(String(cible)).not.toContain(JETON);
  });

  it("retourne bien la transaction — la jeter perdrait tout le traçage", () => {
    const evt = { transaction: "/fr/formations", request: { url: "https://a.test/fr" } };
    expect(piiScrubBeforeSendTransaction(evt as never)).not.toBeNull();
  });
});

describe("questionnaire de cadrage en ligne — le jeton du lien client (2026-10-01)", () => {
  // Forme réelle : `/questionnaire/<uuid>/<HMAC base64url de 43 caractères>`.
  const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
  // Un VRAI jeton, fabriqué par le module de production (forme et alphabet réels).
  const JETON_Q = jetonQuestionnaire(ID) as string;
  const URL_Q = `https://axion-ia.com/questionnaire/${ID}/${JETON_Q}`;

  it("🔴 masque le jeton dans l'URL de la page et dans celle de l'action serveur", () => {
    for (const url of [URL_Q, `${URL_Q}?envoye=1`, `${URL_Q}?erreur=vide`]) {
      const nettoye = piiScrubBeforeSend({ request: { url } } as never);
      expect(nettoye?.request?.url).not.toContain(JETON_Q);
      expect(nettoye?.request?.url).toContain(`/questionnaire/${ID}/[TOKEN]`);
    }
  });

  it("masque le jeton d'une TRANSACTION (nom et http.target)", () => {
    const nettoye = piiScrubBeforeSendTransaction({
      transaction: `/questionnaire/${ID}/${JETON_Q}`,
      contexts: { trace: { data: { "http.target": `/questionnaire/${ID}/${JETON_Q}` } } },
    } as never);
    expect(nettoye?.transaction).not.toContain(JETON_Q);
    const cible = (nettoye?.contexts?.["trace"] as { data?: Record<string, unknown> } | undefined)
      ?.data?.["http.target"];
    expect(String(cible)).not.toContain(JETON_Q);
  });

  it("contre-épreuve : `/questionnaire/<uuid>` seul reste lisible", () => {
    const url = `https://axion-ia.com/questionnaire/${ID}`;
    const nettoye = piiScrubBeforeSend({ request: { url } } as never);
    expect(nettoye?.request?.url).toBe(url);
  });
});

describe("changement d'IBAN d'un apporteur (plan apporteurs-changement-iban, lot 3)", () => {
  const DEMANDE = "9f1c2b3a-4d5e-4f60-8a7b-1c2d3e4f5a6b";
  // Forme d'une signature de `fabriqueLienSigne` : base64url, sans point.
  const SIGNATURE = "Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZmdoaWprbG1ub3A";
  const LIEN = `/apporteur/dossier/compte/${DEMANDE}/${SIGNATURE}`;

  it("🔴 masque la signature du lien de confirmation ou d'opposition dans l'URL", () => {
    const nettoye = piiScrubBeforeSend({
      request: { url: `https://axion-ia.com${LIEN}` },
    } as never);
    expect(nettoye?.request?.url).not.toContain(SIGNATURE);
    expect(nettoye?.request?.url).toContain(`/apporteur/dossier/compte/${DEMANDE}/[TOKEN]`);
  });

  it("🔴 la requête entière est supprimée : corps, cookies, query, en-têtes sensibles", () => {
    expect(estRouteARequeteSecrete(LIEN)).toBe(true);
    expect(estRouteARequeteSecrete(`POST https://axion-ia.com${LIEN}`)).toBe(true);
    expect(corpsAIgnorer(`https://axion-ia.com${LIEN}`)).toBe(true);
    const nettoye = piiScrubBeforeSend({
      request: {
        url: `https://axion-ia.com${LIEN}?s=${SIGNATURE}`,
        data: { signature: SIGNATURE },
        cookies: { a: "b" },
        query_string: `s=${SIGNATURE}`,
        headers: { referer: `https://axion-ia.com${LIEN}`, "user-agent": "x" },
      },
    } as never);
    expect(nettoye?.request?.data).toBeUndefined();
    expect(nettoye?.request?.cookies).toBeUndefined();
    expect(nettoye?.request?.query_string).toBeUndefined();
    expect(JSON.stringify(nettoye)).not.toContain(SIGNATURE);
  });

  it("🔴 la route de la console qui reçoit l'IBAN recopié perd son corps, sous n'importe quel préfixe d'administration", () => {
    const IBAN_RECOPIE = "FR7630006000011234567890189";
    for (const chemin of [
      "/fr/gestion-x7/apporteurs/changements-de-compte/9f1c2b3a",
      "/gestion-x7/apporteurs/changements-de-compte",
      "/fr/[adminPrefix]/apporteurs/changements-de-compte/[id]",
    ]) {
      expect(estRouteARequeteSecrete(chemin), chemin).toBe(true);
      expect(estRouteARequeteSecrete(`POST https://axion-ia.com${chemin}`), chemin).toBe(true);
      expect(corpsAIgnorer(`https://axion-ia.com${chemin}`), chemin).toBe(true);
      const nettoye = piiScrubBeforeSend({
        request: { url: `https://axion-ia.com${chemin}`, data: { ibanRecopie: IBAN_RECOPIE } },
        transaction: `POST ${chemin}`,
      } as never);
      expect(nettoye?.request?.data, chemin).toBeUndefined();
      expect(JSON.stringify(nettoye), chemin).not.toContain(IBAN_RECOPIE);
    }
  });

  it("contre-épreuve : les autres pages de la console apporteurs restent lisibles", () => {
    for (const chemin of [
      "/fr/gestion-x7/apporteurs",
      "/fr/gestion-x7/apporteurs/commissions",
      "/fr/gestion-x7/apporteurs/9f1c2b3a",
      "/fr/gestion-x7/apporteurs/changements-de-comptes-autres",
    ]) {
      expect(estRouteARequeteSecrete(chemin), chemin).toBe(false);
    }
  });
});

describe("jeton de bot Telegram dans l'URL d'un fetch", () => {
  const SECRET = "777:ABCdef_-123";
  const URL_BOT = `https://api.telegram.org/bot${SECRET}/sendMessage`;

  it("🔴 breadcrumb (data.url, message) et contexts.trace.data ressortent sans le jeton", () => {
    const nettoye = piiScrubBeforeSend({
      breadcrumbs: [{ category: "fetch", message: `POST ${URL_BOT}`, data: { url: URL_BOT } }],
      contexts: { trace: { data: { "http.url": URL_BOT } } },
    } as never);
    expect(JSON.stringify(nettoye)).not.toContain(SECRET);
    expect(nettoye?.breadcrumbs?.[0]?.data?.url).toBe(
      "https://api.telegram.org/bot[REDACTED]/sendMessage",
    );
  });

  it("🔴 une span de transaction (description, data) ressort sans le jeton", () => {
    const nettoye = piiScrubBeforeSendTransaction({
      spans: [{ description: `POST ${URL_BOT}`, data: { url: URL_BOT, "http.url": URL_BOT } }],
      breadcrumbs: [{ data: { url: URL_BOT } }],
    } as never);
    expect(JSON.stringify(nettoye)).not.toContain(SECRET);
    expect(JSON.stringify(nettoye)).toContain("/bot[REDACTED]/sendMessage");
  });
});

describe("changement d'adresse e-mail d'un apporteur (lot 3)", () => {
  const DEMANDE = "9f1c2b3a-4d5e-4f60-8a7b-1c2d3e4f5a6b";
  const SIGNATURE = "Zm9vYmFyYmF6cXV4MTIzNDU2Nzg5MGFiY2RlZmdoaWprbG1ub3A";
  const LIEN = `/apporteur/dossier/email/${DEMANDE}/${SIGNATURE}`;

  it("🔴 masque la signature du lien dans l'URL et supprime la requête secrète", () => {
    const nettoye = piiScrubBeforeSend({
      request: { url: `https://axion-ia.com${LIEN}`, data: { signature: SIGNATURE } },
    } as never);
    expect(nettoye?.request?.url).not.toContain(SIGNATURE);
    expect(nettoye?.request?.url).toContain(`/apporteur/dossier/email/${DEMANDE}/[TOKEN]`);
    expect(nettoye?.request?.data).toBeUndefined();
    expect(estRouteARequeteSecrete(LIEN)).toBe(true);
  });
});
