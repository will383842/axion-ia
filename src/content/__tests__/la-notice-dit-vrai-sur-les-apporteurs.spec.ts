// @vitest-environment node

/**
 * Verrou — la politique de confidentialité décrit le tunnel des apporteurs
 * d'affaires, et dit ce que le code fait (2026-09-19).
 *
 * Jusqu'à cette date, `src/content/legal.ts` ne disait RIEN du réseau
 * d'apporteurs : ni les pages qui collectent, ni les e-mails automatiques
 * (kit à 30 minutes, relances à J+2 et J+7), ni la durée de conservation. Or
 * l'invitation envoyée à une personne recommandée renvoie désormais vers cette
 * section : le lien ne peut pas pointer sur un texte absent.
 *
 * Même méthode que `la-notice-dit-vrai-sur-les-candidatures.spec.ts`. Depuis le
 * 2026-10-07 (Will : « je ne veux surtout pas d'effacement »), aucun dossier
 * d'apporteur n'est supprimé automatiquement : la notice le dit, le worker ne
 * supprime plus les fiches archivées, et les deux moitiés sont couplées. Garde
 * de forme, pas de rédaction.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { LEGAL_PAGES } from "../legal";
import { FORMULAIRE } from "../recrutement/tunnel-facebook";
import { VSL_CONSENT_TEXTE } from "@/lib/commercial-application/vsl-apporteur";

const WORKER = join(process.cwd(), "src/server/queue/workers/retention-purge-worker.ts");

function section(locale: "fr" | "en", titre: RegExp): string | undefined {
  const page = LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite");
  return page?.[locale].sections.find((s) => titre.test(s.title))?.body;
}

const FR = () => section("fr", /^Réseau d'apporteurs d'affaires$/);
const EN = () => section("en", /^Business introducer network$/);

/** Le worker supprime-t-il des fiches (`submissions`) ? Commentaires retirés. */
function workerSupprimeDesFiches(): boolean {
  const code = readFileSync(WORKER, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, (bloc) => bloc.replace(/[^\n]/g, ""))
    .replace(/^[ \t]*\/\/.*$/gm, "");
  return /\.submission\s*\.\s*delete/.test(code);
}

describe("la notice dit vrai sur le réseau d'apporteurs", () => {
  it("🔴 la section existe en français ET en anglais", () => {
    expect(FR(), "section FR « Réseau d'apporteurs d'affaires » absente").toBeDefined();
    expect(EN(), "section EN « Business introducer network » absente").toBeDefined();
  });

  it("🔴 aucune suppression automatique : la notice le dit, et le worker n'en fait pas", () => {
    // Les deux moitiés sont COUPLÉES : rétablir la purge des fiches archivées
    // sans changer la notice rougit, et inversement.
    expect(
      workerSupprimeDesFiches(),
      "le worker supprime de nouveau des fiches : interdit par décision du " +
        "responsable de traitement (2026-10-07), et la notice dit le contraire.",
    ).toBe(false);
    expect(FR()).not.toMatch(/suppression automatique/i);
    expect(FR()).not.toMatch(/24 mois/);
    expect(FR()).toMatch(/il n'est pas supprimé automatiquement/);
    expect(EN()).not.toMatch(/automatic deletion/i);
    expect(EN()).not.toMatch(/24 months/);
    expect(EN()).toMatch(/it is not deleted automatically/);
  });

  it("🔴 la notice ne promet plus d'effacement automatique à date des pièces, et dit l'effacement sur demande", () => {
    // Décision de Will du 03/12/2026 : aucune purge automatique des pièces ; la notice
    // s'aligne sur la réalité (effacement sur demande, délai légal d'un mois).
    const fr = FR() ?? "";
    const en = EN() ?? "";
    expect(fr).toMatch(/Pièces justificatives/);
    expect(fr).toMatch(/sont conservées de façon sécurisée, chiffrées, après leur vérification/);
    expect(fr).toMatch(
      /identité, RIB, justificatif d'immatriculation, assurance, vigilance, autres/,
    );
    expect(fr).toMatch(/Vous pouvez demander à tout moment l'effacement de vos pièces/);
    expect(fr).toMatch(
      /délai légal d'un mois, prolongeable de deux mois si la demande est complexe \(vous en êtes alors informé\)/,
    );
    expect(fr).toMatch(/dans les limites de nos obligations légales de conservation/);
    expect(fr).not.toMatch(/effacés? au plus tard/);
    expect(fr).not.toMatch(/six mois après un refus/);
    expect(fr).not.toMatch(/vingt-quatre mois après la dernière activité/);
    expect(fr).not.toMatch(/cinq ans après le plus tardif/);
    expect(fr).not.toMatch(/supprimées? dès/i);
    expect(en).toMatch(/Supporting documents/);
    expect(en).toMatch(/are kept securely, encrypted, after they have been checked/);
    expect(en).toMatch(/ask at any time for your documents to be erased/);
    expect(en).toMatch(
      /legal period of one month, which may be extended by two months if the request is complex/,
    );
    expect(en).toMatch(/within the limits of our legal retention obligations/);
    expect(en).not.toMatch(/erased at the latest/);
    expect(en).not.toMatch(/six months after your application/);
    expect(en).not.toMatch(/twenty-four months after the last activity/);
    expect(en).not.toMatch(/five years after the later/);
  });

  it("🔴 la notice décrit l'historique de connexion à l'espace, en FR et en EN (plan 2026-12-04, lot 8)", () => {
    const fr = FR() ?? "";
    const en = EN() ?? "";
    expect(fr).toMatch(/Historique de connexion à votre espace/);
    expect(fr).toMatch(
      /Votre adresse IP n'est jamais conservée en clair, seulement une empreinte codée \(un pseudonyme\)/,
    );
    expect(fr).toMatch(/ville approximative, fournie par Cloudflare/);
    expect(fr).toMatch(/intérêt légitime \(RGPD art\. 6\.1\.f\)/);
    expect(en).toMatch(/Connection history for your space/);
    expect(en).toMatch(
      /Your IP address is never kept in clear, only a coded fingerprint \(a pseudonym\)/,
    );
    expect(en).toMatch(/approximate city, provided by Cloudflare/);
    expect(en).toMatch(/legitimate interest \(GDPR art\. 6\.1\.f\)/);
  });

  it("🔴 la durée de l'historique de connexion (12 mois) est la même en FR et en EN, et rien n'y est supprimé", () => {
    const fr = FR() ?? "";
    const en = EN() ?? "";
    expect(fr).toMatch(
      /Durée : 12 mois ; au-delà, l'empreinte d'IP, l'appareil, le système, le navigateur, le pays et la ville sont retirés ; seuls restent la date et l'heure de début et de fin, la nature de l'événement \(visite, tentative d'accès, déconnexion ou demande de lien\), le nombre de pages vues ou de tentatives, l'indication d'une ouverture qui semble automatique et le numéro du lien utilisé, rattachés à votre dossier et conservés aussi longtemps que lui\. Si vous demandez l'effacement de votre dossier, ces mêmes informations sont retirées sans attendre, et ce qui reste suit le sort de votre dossier/,
    );
    expect(en).toMatch(
      /Retention: 12 months; after that, the IP fingerprint, device, system, browser, country and city are removed; only the start and end date and time, the nature of the event \(visit, access attempt, sign-out or link request\), the number of pages viewed or attempts, whether the opening looked automatic and the number of the link used remain, attached to your file and kept as long as it is\. If you ask for your file to be erased, the same information is removed without delay, and what remains follows your file/,
    );
    // La notice ne promet pas la suppression de la ligne : le modèle ne la supprime jamais.
    expect(fr).not.toMatch(/historique[^.]*supprimé/i);
    expect(en).not.toMatch(/history[^.]*deleted/i);
  });

  it("🔴 la notice cite les vérifications d'entreprise et leur durée de 5 ans, en FR et en EN", () => {
    const fr = FR()?.split("Vérifications d'entreprise : ")[1] ?? "";
    const en = EN()?.split("Company checks: ")[1] ?? "";
    for (const motif of [
      /SIREN et le SIRET/,
      /la réponse donnée, la date et l'écran utilisé/,
      /exécution de votre contrat \(RGPD art\. 6\.1\.b\)/,
      /CRM\) ne reçoit que le numéro de l'entreprise et une date de fin, jamais votre nom/,
      /Durée : 5 ans après la vérification/,
      /les numéros sont retirés/,
    ])
      expect(fr, String(motif)).toMatch(motif);
    for (const motif of [
      /SIREN and SIRET/,
      /the answer given, the date and the screen used/,
      /performance of your contract \(GDPR art\. 6\.1\.b\)/,
      /CRM\) receives only the company's number and an end date, never your name/,
      /Retention: 5 years after the check/,
      /the numbers are removed/,
    ])
      expect(en, String(motif)).toMatch(motif);
  });

  it("🔴 la notice nomme chaque champ réellement conservé après l'allègement (ApporteurConnexion)", () => {
    // Champs du modèle : ce qui reste après l'allègement = tous sauf ipHash, appareil,
    // systeme, navigateur, pays, ville. Si le schéma gagne un champ, ce test rougit
    // tant qu'il n'est pas classé ici ET dit dans la notice.
    const schema = readFileSync(join(process.cwd(), "prisma/schema.prisma"), "utf8");
    const bloc = /model ApporteurConnexion \{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";
    const champs = bloc
      .split("\n")
      .map((l) => /^\s{2}([a-zA-Z]+)\s+\S+/.exec(l)?.[1])
      .filter((c): c is string => Boolean(c));
    const videes = ["ipHash", "appareil", "systeme", "navigateur", "pays", "ville"];
    const gardees = champs.filter((c) => !videes.includes(c)).sort();
    expect(
      gardees,
      "un champ conservé a été ajouté ou retiré : classez-le et mettez la notice à jour",
    ).toEqual(
      [
        "allegeeAt",
        "apporteurId",
        "automatique",
        "debutAt",
        "evenement",
        "finAt",
        "id",
        "nombre",
        "versionLien",
      ].sort(),
    );
    const fr = FR() ?? "";
    const en = EN() ?? "";
    const frReste = fr.slice(fr.indexOf("seuls restent"));
    const enReste = en.slice(en.indexOf("only the start"));
    for (const motif of [
      /date et l'heure de début et de fin/, // debutAt, finAt
      /nature de l'événement/, // evenement
      /nombre de pages vues ou de tentatives/, // nombre
      /ouverture qui semble automatique/, // automatique
      /numéro du lien utilisé/, // versionLien
    ]) {
      expect(frReste, String(motif)).toMatch(motif);
    }
    for (const motif of [
      /start and end date and time/,
      /nature of the event/,
      /pages viewed or attempts/,
      /opening looked automatic/,
      /number of the link used/,
    ]) {
      expect(enReste, String(motif)).toMatch(motif);
    }
    // Le numéro du lien est aussi annoncé dans la liste de ce qui est collecté.
    expect(fr).toMatch(/le numéro du lien d'accès utilisé/);
    expect(en).toMatch(/the number of the access link used/);
  });

  it("🔴 couplage : la durée de 12 mois n'est promise que si un module d'allègement existe dès qu'une connexion est enregistrée", () => {
    const racine = join(process.cwd(), "src");
    const fichiers: string[] = [];
    const parcourir = (d: string): void => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const c = join(d, e.name);
        if (e.isDirectory()) {
          if (e.name === "__tests__" || e.name === "node_modules") continue;
          parcourir(c);
        } else if (/\.tsx?$/.test(e.name) && !/\.(spec|test)\.tsx?$/.test(e.name)) {
          fichiers.push(c);
        }
      }
    };
    parcourir(racine);
    const lire = (f: string) => readFileSync(f, "utf8");
    const appelants = fichiers.filter(
      (f) => !f.endsWith("journal-connexions.ts") && /\bnoterConnexion\(/.test(lire(f)),
    );
    const allegement = fichiers.filter((f) => {
      const t = lire(f);
      return (
        /apporteurConnexion\.updateMany/.test(t) &&
        /debutAt:\s*\{\s*lt\b/.test(t) &&
        !f.endsWith("rgpd-erase.ts")
      );
    });
    if (appelants.length > 0) {
      expect(
        allegement.length,
        `noterConnexion( est appelé dans ${appelants.join(", ")} mais aucun module n'allège les connexions de plus de 12 mois (updateMany sur debutAt: { lt }) : la notice promet 12 mois`,
      ).toBeGreaterThan(0);
    }
  });

  it("🔴 les cases de consentement ne promettent plus de durée de suppression", () => {
    // Le texte coché est une promesse faite à la personne : il dit la même
    // chose que la notice (formulaire court et page vidéo).
    for (const texte of [FORMULAIRE.consent, VSL_CONSENT_TEXTE]) {
      expect(texte).not.toMatch(/\d+\s*mois/);
      expect(texte).toMatch(/conservées pour garder la trace de nos échanges/);
    }
  });

  it("🔴 env.ts garde, à côté de APPORTEURS_PURGE_RGPD, la décision de ne jamais l'allumer", () => {
    const env = readFileSync(join(process.cwd(), "src/env.ts"), "utf8");
    const i = env.indexOf("APPORTEURS_PURGE_RGPD: z");
    expect(i).toBeGreaterThan(0);
    const voisinage = env.slice(Math.max(0, i - 600), i);
    expect(voisinage).toContain('ne jamais poser APPORTEURS_PURGE_RGPD, ni "essai" ni "appliquer"');
  });

  it("annonce les relances automatiques à J+2 et J+7, et le kit à 30 minutes", () => {
    expect(FR()).toContain("J+2");
    expect(FR()).toContain("J+7");
    expect(FR()).toContain("30 minutes");
    expect(EN()).toMatch(/2 days/);
    expect(EN()).toMatch(/7 days/);
    expect(EN()).toContain("30 minutes");
  });

  it("annonce les deux rappels de l'invitation à l'échange (J+3, J+7), comme le passage quotidien", () => {
    // Source : `lib/commercial-application/relance-invitation.ts` (DELAI_J3_MS,
    // DELAI_J7_MS, RELANCES_MAX = 2).
    expect(FR()).toMatch(
      /deux rappels au plus vous sont adressés trois et sept jours après l'invitation/,
    );
    expect(EN()).toMatch(/at most two reminders follow, 3 days and 7 days after the invitation/);
  });

  it("annonce qu'une réponse par e-mail arrête les rappels, et ce qui en est gardé (relevé Zoho)", () => {
    // Source : `features/commercial-application/reponses-entrantes-apporteur.ts`
    // (objet ≤ 500, extrait ≤ 300 chiffré, jamais le corps ni les pièces jointes).
    expect(FR()).toMatch(
      /votre réponse, reçue dans notre messagerie Zoho Mail, arrête ces rappels/,
    );
    expect(FR()).toMatch(/la date, l'objet et un court extrait/);
    expect(FR()).toMatch(/jamais le message entier ni ses pièces jointes/);
    expect(EN()).toMatch(/your reply, received in our Zoho Mail mailbox, stops these reminders/);
    expect(EN()).toMatch(/never the whole message or its attachments/);
  });

  it("ne promet pas « jamais transmises » : des destinataires existent, ils sont nommés", () => {
    expect(FR()).not.toMatch(/jamais transmises/i);
    expect(FR()).toContain("ZeptoMail");
    expect(FR()).toContain("Telegram");
    expect(FR()).toMatch(/ni vendues ni cédées/);
  });

  it("🔴 l'historique de visites : les deux usages ajoutés suivent les finalités (phrases accordées)", () => {
    expect(FR() ?? "").toContain(
      "Finalités : la sécurité de votre espace et l'aide que nous vous apportons pour y accéder. Cet historique nous sert aussi à savoir si vous avez pu lire, dans votre espace, une information sur vos données, et à améliorer les espaces personnels.",
    );
    expect(EN() ?? "").toContain(
      "Purposes: the security of your space and the help we give you to access it. We also use this history to know whether you were able to read, in your space, information about your data, and to improve the personal spaces.",
    );
  });

  it("🔴 annonce l'envoi du contrat d'apporteur au CRM, parmi les destinataires (phrase acceptée)", () => {
    const fr = FR() ?? "";
    const en = EN() ?? "";
    const phrase =
      "Dès que nous vous envoyons un contrat d'apporteur, notre logiciel interne de gestion de la relation client (CRM) reçoit l'état et les dates de ce contrat, le type de votre activité (particulier ou société) et un code calculé à partir de votre adresse e-mail, jamais l'adresse elle-même. Cela sert à suivre votre contrat et à ne jamais vous démarcher.";
    const anglais =
      "As soon as we send you a business introducer contract, our internal customer relationship management software (CRM) receives the status and dates of that contract, your type of activity (private individual or company) and a code calculated from your email address, never the address itself. This is used to follow your contract and never to canvass you.";
    expect(fr).toContain(phrase);
    expect(en).toContain(anglais);
    for (const [texte, debut, fin, ajout] of [
      [fr, "Destinataires : ", "Vos données ne sont ni vendues", phrase],
      [en, "Recipients: ", "Your data is neither sold", anglais],
    ] as const) {
      expect(texte.indexOf(ajout)).toBeGreaterThan(texte.indexOf(debut));
      expect(texte.indexOf(ajout)).toBeLessThan(texte.indexOf(fin));
    }
  });

  it("vouvoie : aucun tutoiement dans une page légale", () => {
    const texte = ` ${FR() ?? ""} `;
    expect(texte).not.toMatch(/[\s(«'’](tu|ta|ton|tes|te|toi)[\s,.;:)»]/i);
  });

  it("🔴 APPORTEURS_PURGE_RGPD n'est posée ni au déploiement, ni dans les Dockerfile, ni avec une valeur dans .env.example", () => {
    const lire = (f: string): string => {
      try {
        return readFileSync(join(process.cwd(), f), "utf8");
      } catch {
        return "";
      }
    };
    const racine = readdirSync(process.cwd()).filter((f) => f.startsWith("Dockerfile"));
    for (const f of [".github/workflows/deploy-coolify.yml", ...racine]) {
      expect(lire(f), f).not.toContain("APPORTEURS_PURGE_RGPD");
    }
    const lignes = lire(".env.example")
      .split("\n")
      .filter((l) => l.includes("APPORTEURS_PURGE_RGPD") && !l.trim().startsWith("#"));
    for (const l of lignes) {
      expect(l, ".env.example").toMatch(/APPORTEURS_PURGE_RGPD\s*=\s*(#.*)?$/);
    }
  });
});
