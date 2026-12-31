// GARDE (#2464, fiche 2) : le code ne chiffre aucune colonne absente du registre et des cas spéciaux.
// Lecture statique des sources ; aucune base, aucune clé.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { CAS_SPECIAUX, COLONNES_CHIFFREES, COLONNES_JSON } from "@/lib/pii-colonnes-chiffrees";

import { appelsChiffrants, sources, type Appel } from "../analyse-chiffrements";

const racine = process.cwd();
const fichiers = sources(racine, ["src", "scripts", "prisma/seeds"]);
// Le script de rotation rechiffre ce que le registre lui donne : il n'ajoute aucune colonne.
const appels = appelsChiffrants(fichiers).filter((a) => !a.fichier.startsWith("scripts/securite/"));

const CONNUES = new Set([
  ...COLONNES_CHIFFREES.map((c) => `${c.modele}.${c.champ}`),
  ...CAS_SPECIAUX.filter((c) => c.genre !== "r2").map((c) => c.nom),
  ...COLONNES_JSON.map((c) => `${c.modele}.${c.champ}`),
]);
const R2 = CAS_SPECIAUX.filter((c) => c.genre === "r2").map((c) => c.nom);

// ─── Schéma ──────────────────────────────────────────────────────────────────────────────────────────────────────
const schema = new Map<string, Map<string, string>>();
for (const bloc of readFileSync(resolve(racine, "prisma/schema.prisma"), "utf8").matchAll(
  /^model (\w+) \{\n([\s\S]*?)\n\}/gm,
)) {
  const champs = new Map<string, string>();
  for (const l of (bloc[2] as string).split("\n")) {
    const m = /^\s+(\w+)\s+(\w+)/.exec(l);
    if (m) champs.set(m[1] as string, m[2] as string);
  }
  schema.set(bloc[1] as string, champs);
}
const delegue = (modele: string): string => modele.charAt(0).toLowerCase() + modele.slice(1);
const majuscule = (d: string): string => d.charAt(0).toUpperCase() + d.slice(1);

/** La colonne écrite, quand elle se lit dans l'appel Prisma (relations et JSON compris). */
function colonneDe(a: Appel): string | undefined {
  if (!a.modele) return undefined;
  let modele = majuscule(a.modele);
  for (const cle of a.chemin) {
    const type = schema.get(modele)?.get(cle);
    if (type === undefined) continue; // `data`, `create`, `update`, `where`…
    if (schema.has(type)) modele = type;
    else return `${delegue(modele)}.${cle}`; // colonne (un JSON : la suite du chemin est DANS la colonne)
  }
  return undefined;
}

// ─── Écritures INDIRECTES : la colonne ne se lit pas à l'endroit du chiffrement ───────────────────────────────────
// Ajouter un appel dans un de ces fichiers fait rougir le compte : relisez-le et déclarez sa colonne.
type Indirect = { appels: number; colonnes?: readonly string[]; horsBase?: string };
const noms = (modele: string, champs: string): string[] =>
  champs.split(" ").map((c) => `${modele}.${c}`);
const IDENTITE = ["submission.details"];
const HORS_FILE = "file d'envoi (Redis), code à usage unique de quelques minutes";
const HORS_COOKIE = "cookie du navigateur, durée de quelques minutes";

const INDIRECTS: Readonly<Record<string, Indirect>> = {
  "prisma/seeds/challenges-bac-a-sable.ts": {
    appels: 4,
    colonnes: [
      ...noms("apporteurReseau", "nom email"),
      ...noms("presentationEntreprise", "personneNom personneEmail"),
    ],
  },
  "prisma/seeds/recrutement/index.ts": {
    appels: 4,
    colonnes: noms("jobApplication", "firstName lastName email phone"),
  },
  "scripts/admin-chiffrer-secrets-2fa.ts": { appels: 1, colonnes: ["adminUser.twoFactorSecret"] },
  "src/app/apporteur/dossier/[id]/[jeton]/_v10/carnet/actions.ts": {
    appels: 2,
    horsBase: HORS_COOKIE,
  },
  "src/app/apporteur/dossier/[id]/[jeton]/_v10/carnet/recherche.ts": {
    appels: 1,
    horsBase: HORS_COOKIE,
  },
  "src/app/apporteur/dossier/[id]/[jeton]/_v10/carnet/saisie-refusee.ts": {
    appels: 1,
    horsBase: HORS_COOKIE,
  },
  "src/features/admin-emails/zoho-envoyes/passage.ts": {
    appels: 1,
    colonnes: ["emailZohoEnvoye.extraitChiffre"],
  },
  "src/features/admin-submissions/reponses-entrantes-contact.ts": {
    appels: 2,
    colonnes: noms("submissionInboundReply", "corpsChiffre excerpt"),
  },
  "src/features/apporteurs-reseau/carnet/service.ts": {
    appels: 5,
    colonnes: noms(
      "apporteurListeInterlocuteur",
      "prenom nom fonction emailChiffre telephoneChiffre",
    ),
  },
  "src/features/apporteurs-reseau/correction-coordonnees.ts": {
    appels: 2,
    colonnes: [...noms("apporteurReseau", "email telephone"), "activityLog.changes"],
  },
  "src/features/apporteurs-reseau/facture-recue.ts": {
    appels: 1,
    colonnes: ["R2 : factures reçues des apporteurs (`apporteurFactureRecue.cleR2`)"],
  },
  "src/features/apporteurs-reseau/ma-liste.ts": { appels: 3, colonnes: ["apporteurListe.note"] },
  "src/features/apporteurs-reseau/page-equipe.ts": {
    appels: 1,
    colonnes: ["teamMember.contactEmailEnc"],
  },
  "src/features/apporteurs-reseau/pieces-chiffrement.ts": {
    appels: 2,
    colonnes: ["pieceApporteurContenu.octets"],
  },
  "src/features/commercial-application/lead-vsl-actions.ts": {
    appels: 2,
    colonnes: ["submission.contactPhone", ...IDENTITE],
  },
  "src/features/conformite-rgpd/incidents.ts": {
    appels: 1,
    colonnes: noms(
      "incidentDonnees",
      "description donneesConcernees categoriesPersonnes consequences mesuresPrises motifNonDeclaration motifNonInformation",
    ),
  },
  "src/features/dossier-client/fiche/notes.ts": {
    appels: 1,
    colonnes: ["clientNote.contenuChiffre"],
  },
  // Sonde de la clé avant reprise : rien n'est écrit par cet appel.
  "src/features/dossier-client/reprise-historique.ts": {
    appels: 1,
    horsBase: "sonde de clé, résultat jeté",
  },
  "src/features/emails-non-ranges/chiffrer-texte.ts": {
    appels: 1,
    colonnes: noms("emailNonRange", "adresseChiffree nomChiffre objetChiffre extraitChiffre"),
  },
  "src/features/emails-non-ranges/releve.ts": {
    appels: 7,
    colonnes: noms("emailNonRange", "adresseChiffree nomChiffre objetChiffre extraitChiffre"),
  },
  "src/features/job-application/actions.ts": {
    appels: 4,
    colonnes: noms("jobApplication", "firstName lastName email phone"),
  },
  "src/features/questionnaire-preaudit/brouillon.ts": {
    appels: 1,
    colonnes: ["questionnaireAvantAuditBrouillon.donnees"],
  },
  "src/features/review-submission/actions.ts": {
    appels: 1,
    colonnes: ["customerReview.contactEmailEnc"],
  },
  "src/features/tour-de-france/chiffrement.ts": {
    appels: 1,
    colonnes: noms("tourDemande", "nom email telephone"),
  },
  "src/features/tour-de-france/enregistrer.ts": {
    appels: 2,
    colonnes: noms("tourDemande", "nom email"),
  },
  // Bloc donné à `creerOuRetrouver` (double-envoi.ts), qui crée la ligne.
  "src/features/unified-contact/traiter.ts": {
    appels: 3,
    colonnes: noms("submission", "contactName contactEmail contactPhone"),
  },
  "src/lib/auth-2fa-secret.ts": { appels: 2, colonnes: ["adminUser.twoFactorSecret"] },
  "src/lib/chiffrer-parole.ts": {
    appels: 1,
    horsBase: "enveloppe commune : ses appelants sont relevés un par un",
  },
  "src/lib/rgpd-erase.ts": {
    appels: 2,
    colonnes: ["emailManuel.destinataireChiffre", "emailNonRange.adresseChiffree"],
  },
  "src/scripts/qualiopi/chiffrer-details-adaptation-positionnement.ts": {
    appels: 2,
    colonnes: ["questionnaire.reponses"],
  },
  "src/server/actions/qualiopi/portail.ts": {
    appels: 3,
    colonnes: ["trainee.handicapDetailsChiffre"],
  },
  "src/server/actions/qualiopi/trainees.ts": {
    appels: 2,
    colonnes: ["trainee.handicapDetailsChiffre"],
  },
  "src/server/audit-terrain/reception.ts": {
    appels: 1,
    colonnes: ["auditTerrainEvenement.donneesChiffrees", "auditTerrainRapport.contenuChiffre"],
  },
  "src/server/contact/identite-contact.ts": { appels: 2, colonnes: IDENTITE },
  "src/server/email/code-en-file.ts": { appels: 1, horsBase: HORS_FILE },
  "src/server/equipe/demandes/parole-appel.ts": {
    appels: 4,
    colonnes: noms("teamMemberDemandeAppel", "personneJointe note controleMotif"),
  },
  "src/server/guides-reseau/page-confirmation.ts": {
    appels: 1,
    colonnes: ["contactGuideReseau.prenom"],
  },
  "src/server/pieces/depot-controle.ts": {
    appels: 1,
    horsBase: "enveloppe commune : ses appelants sont relevés un par un",
  },
  "src/server/qualiopi/adaptation/automatique/traiter-declaration.ts": {
    appels: 1,
    colonnes: ["trainee.handicapDetailsChiffre"],
  },
  "src/server/qualiopi/adaptation/detail-sante-chiffre.ts": {
    appels: 1,
    colonnes: ["trainee.handicapDetailsChiffre"],
  },
  "src/server/qualiopi/devis/code-signature-devis.ts": { appels: 2, horsBase: HORS_FILE },
  "src/server/qualiopi/formateurs-independants/changements-coordonnees.ts": {
    appels: 2,
    colonnes: ["demandeChangementFormateur.valeur", "trainer.iban"],
  },
  "src/server/qualiopi/formateurs-independants/code-signature-envoi.ts": {
    appels: 2,
    horsBase: HORS_FILE,
  },
  "src/server/qualiopi/formateurs-independants/depot.ts": {
    appels: 1,
    colonnes: ["trainerDocumentContenu.octets"],
  },
  "src/server/qualiopi/formateurs-independants/dossier.ts": {
    appels: 2,
    colonnes: ["trainer.iban", "trainerDocumentContenu.octets"],
  },
  "src/server/reviews/invitations-clients.ts": {
    appels: 1,
    colonnes: ["reviewInvitation.emailEnc"],
  },
  "src/server/securite/envois-pieges.ts": { appels: 1, colonnes: ["activityLog.changes"] },
  "src/server/visio/morceaux.ts": { appels: 1, colonnes: ["R2 : morceaux de son des visios"] },
  "src/server/visio/temoin-cle.ts": { appels: 1, colonnes: ["setting.value"] },
};

describe("garde : toute colonne chiffrée par le code est au registre", () => {
  it("l'analyse voit bien le code (sinon la garde serait verte à vide)", () => {
    expect(appels.length).toBeGreaterThan(200);
  });

  it("écritures Prisma directes : la colonne est au registre ou dans les cas spéciaux", () => {
    const absentes = appels.flatMap((a) => {
      const colonne = colonneDe(a);
      return colonne && !CONNUES.has(colonne) ? [`${colonne} (${a.fichier}:${a.ligne})`] : [];
    });
    expect(absentes).toEqual([]);
  });

  it("écritures indirectes : chaque fichier est déclaré, avec son nombre exact d'appels", () => {
    const releve: Record<string, number> = {};
    for (const a of appels) if (!colonneDe(a)) releve[a.fichier] = (releve[a.fichier] ?? 0) + 1;
    const declare = Object.fromEntries(Object.entries(INDIRECTS).map(([f, d]) => [f, d.appels]));
    expect(releve).toEqual(declare);
  });

  it("écritures indirectes : les colonnes déclarées sont au registre ou dans les cas spéciaux", () => {
    const absentes = Object.entries(INDIRECTS).flatMap(([f, d]) =>
      (d.colonnes ?? [])
        .filter((c) => !CONNUES.has(c) && !R2.includes(c))
        .map((c) => `${c} (${f})`),
    );
    expect(absentes).toEqual([]);
    for (const d of Object.values(INDIRECTS)) expect(!!d.horsBase).toBe(!d.colonnes);
  });

  // Les recopies d'un chiffré (`champ: autre.champChiffre`) n'appellent rien : le NOM de la colonne les trahit.
  it("toute colonne du schéma nommée « chiffrée » est au registre", () => {
    const absentes: string[] = [];
    for (const [modele, champs] of schema)
      for (const champ of champs.keys())
        if (/(Chiffre|Chiffree|Chiffres|Chiffrees|Enc)$/.test(champ)) {
          const nom = `${delegue(modele)}.${champ}`;
          if (!CONNUES.has(nom)) absentes.push(nom);
        }
    expect(absentes).toEqual([]);
  });

  it("aucun chiffrement AES écrit à la main hors des fichiers connus", () => {
    const directs = [...fichiers]
      .filter(([, sf]) => /\bcreateCipheriv\s*\(/.test(sf.text))
      .map(([f]) => f)
      .filter((f) => !f.startsWith("scripts/securite/"))
      .sort();
    expect(directs).toEqual([
      "scripts/import-cv-apporteurs.mjs", // même clé, colonnes `submission.contact*` (relevé ci-dessus)
      "src/lib/pii-crypto.ts",
      "src/server/email/opposition-jeton.ts", // autre secret (`OPPOSITION_JETON_SECRET`), jeton d'URL
      "src/server/email/pieces-jointes-apercu.ts", // autre secret (`AUTH_SECRET`), jeton d'URL
    ]);
  });
});

describe("garde : les colonnes JSON déclarées existent telles quelles dans le schéma", () => {
  const texte = readFileSync(resolve(racine, "prisma/schema.prisma"), "utf8");

  it("table (@@map), colonne et clé (@map), types Json et clé primaire", () => {
    for (const c of COLONNES_JSON) {
      const nom = `${c.modele}.${c.champ}`;
      const bloc =
        new RegExp(`^model ${majuscule(c.modele)} \\{\\n([\\s\\S]*?)\\n\\}`, "m").exec(
          texte,
        )?.[1] ?? "";
      expect(bloc, nom).not.toBe("");
      expect(/@@map\("(\w+)"\)/.exec(bloc)?.[1], nom).toBe(c.table);
      const ligne = (champ: string): string =>
        new RegExp(`^\\s+${champ}\\s.*$`, "m").exec(bloc)?.[0] ?? "";
      const sql = (champ: string): string => /@map\("(\w+)"\)/.exec(ligne(champ))?.[1] ?? champ;
      expect(ligne(c.champ), nom).toMatch(/\sJson\??(\s|$)/);
      expect(sql(c.champ), nom).toBe(c.colonne);
      expect(ligne(c.cle.champ), nom).toMatch(/@id\b/);
      expect(sql(c.cle.champ), nom).toBe(c.cle.colonne);
      expect(ligne(c.cle.champ).includes("@db.Uuid"), nom).toBe(c.cle.type === "uuid");
    }
  });
});
