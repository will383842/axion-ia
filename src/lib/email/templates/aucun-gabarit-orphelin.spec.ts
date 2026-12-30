/**
 * Garde : aucun gabarit d'e-mail ne doit être ORPHELIN.
 *
 * ── LE DOUTE QUE CETTE GARDE LÈVE ───────────────────────────────────
 *
 * Le 2026-09-01, après la refonte du parc d'e-mails, **deux gabarits sur
 * quarante-quatre** avaient été observés en vrai dans une boîte de réception.
 * Les quarante-deux autres étaient prouvés par le rendu : objet borné,
 * pré-en-tête distinct, régime de famille, mentions légales. Rien ne prouvait
 * en revanche qu'un ÉVÉNEMENT les déclenche : un gabarit peut être impeccable
 * et n'être appelé par personne — du code mort qui passe toutes les gardes de
 * contenu.
 *
 * ── CE QUE CETTE GARDE PROUVE, ET CE QU'ELLE NE PROUVE PAS ──────────────
 *
 * ✅ Elle prouve que chaque nom du registre est **cité par du code de
 *    production** — hors du dossier des gabarits, hors des tests. C'est la
 *    condition nécessaire pour qu'un événement puisse l'enfiler.
 *
 * ❌ Elle ne prouve PAS que le chemin qui le cite est atteignable, ni qu'il
 *    part vraiment. Une citation dans une branche morte la satisferait. Le seul
 *    contrôle qui tranche cela reste un envoi réel observé en boîte.
 *
 * Écrire cette limite ici plutôt que de la sous-entendre : une garde dont on
 * surestime la portée est plus dangereuse que pas de garde, parce qu'elle
 * ferme la question.
 *
 * ── POURQUOI LA LISTE N'EST PAS RECOPIÉE ────────────────────────────
 *
 * Elle est lue dans `EMAIL_TEMPLATE_NAMES`, à chaque exécution. Une liste écrite
 * en dur finirait par surveiller sa copie : le gabarit ajouté demain n'y
 * figurerait pas, et la suite resterait verte en ne regardant rien.
 */

import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { EMAIL_TEMPLATE_NAMES } from "./index";
import { NOM_ESPACE_CLIENT_INVITATION, NOM_ESPACE_CLIENT_LIEN } from "./espace-client-noms";
import { DORMANTS, gabaritEteintParInterrupteur } from "@/server/email/apercu/catalogue";
import { gabaritEnSommeil } from "@/server/qualiopi/financements/sommeil";
import { NOMS_APPEL_TOUS } from "./demande-appel-noms";

const RACINE_SRC = join(process.cwd(), "src");
const DOSSIER_GABARITS = join("src", "lib", "email", "templates");
/**
 * 🔴 Lot 4 (2026-09-02) — cette garde était VERTE PAR CONSTRUCTION. Le catalogue
 * d'aperçu (`src/server/email/apercu/catalogue.ts`) est un fichier de
 * production qui cite les 44 noms comme clés : chaque gabarit y était « cité »,
 * orphelin ou pas. Cinq gabarits sans aucun appelant passaient. On exclut le
 * dossier d'aperçu du balayage, et on lit les dormants DÉCLARÉS par le
 * catalogue plutôt qu'une liste recopiée ici.
 */
const DOSSIER_APERCU = join("src", "server", "email", "apercu");
/**
 * Même raison : l'union de types `EmailJobName` (`src/server/queue/types.ts`)
 * énumère les 44 noms. Un TYPE n'est pas un appelant.
 */
const FICHIER_TYPES = join("src", "server", "queue", "types.ts");

/**
 * Tous les fichiers de code de PRODUCTION : ni les gabarits eux-mêmes (qui se
 * citent forcément), ni les tests (qui citeraient un gabarit mort sans que ça
 * signifie quoi que ce soit pour un client).
 */
function fichiersDeProduction(): string[] {
  const trouves: string[] = [];
  const parcourir = (dossier: string): void => {
    for (const entree of readdirSync(dossier)) {
      const complet = join(dossier, entree);
      if (statSync(complet).isDirectory()) {
        if (entree === "__tests__" || entree === "node_modules") continue;
        parcourir(complet);
        continue;
      }
      if (!entree.endsWith(".ts") && !entree.endsWith(".tsx")) continue;
      if (entree.includes(".spec.") || entree.includes(".test.")) continue;
      if (complet.includes(DOSSIER_GABARITS)) continue;
      if (complet.includes(DOSSIER_APERCU)) continue;
      if (complet.endsWith(FICHIER_TYPES)) continue;
      trouves.push(complet);
    }
  };
  parcourir(RACINE_SRC);
  return trouves;
}

/** Gabarits que leur émetteur nomme par une constante du dossier des gabarits, jamais en toutes lettres. */
const PAR_CONSTANTE: Readonly<Record<string, string>> = {
  [NOM_ESPACE_CLIENT_INVITATION]: "NOM_ESPACE_CLIENT_INVITATION",
  [NOM_ESPACE_CLIENT_LIEN]: "NOM_ESPACE_CLIENT_LIEN",
};

describe("registre des gabarits — aucun orphelin", () => {
  const fichiers = fichiersDeProduction();
  const sources = fichiers.map((f) => readFileSync(f, "utf8"));

  it("lit bien un corpus non vide — sinon la garde serait verte en ne regardant rien", () => {
    expect(
      fichiers.length,
      "aucun fichier de production trouvé : l'arborescence a changé ?",
    ).toBeGreaterThan(200);
    expect(EMAIL_TEMPLATE_NAMES.length).toBeGreaterThan(30);
  });

  it(`${"🔴"} chaque gabarit est cité par du code de production`, () => {
    const dormants = new Set<string>(DORMANTS);
    const orphelins = EMAIL_TEMPLATE_NAMES.filter((n) => !dormants.has(n)).filter(
      (nom) =>
        !sources.some(
          (s) => s.includes(nom) || (nom in PAR_CONSTANTE && s.includes(PAR_CONSTANTE[nom]!)),
        ),
    );

    expect(
      orphelins,
      "Ces gabarits ne sont cités NULLE PART hors du dossier des gabarits et " +
        "des tests. Aucun événement ne peut donc les enfiler : ils sont rendus " +
        "impeccablement, gardés par toutes les règles du référentiel, et " +
        "n'arriveront jamais chez personne. Soit brancher l'événement qui les " +
        "déclenche, soit les retirer du registre — mais ne pas les laisser " +
        "donner l'illusion d'un parc complet.",
    ).toEqual([]);
  });
});

describe("registre des gabarits — les dormants sont vraiment dormants", () => {
  it("🔴 un gabarit déclaré dormant par le catalogue n'est cité par aucun code de production", () => {
    // Exceptions NOMINATIVES, par fichier ET par nom : un fichier n'est exempté que pour les
    // noms listés ici, jamais en bloc. La purge de conservation (lot L6) cite un gabarit
    // dormant pour EFFACER ses anciennes lignes d'`email_logs`, jamais pour l'envoyer ; si
    // elle se mettait à en citer un autre, la garde rougirait. (Lot présence 2/3 : les deux
    // gabarits de présence ne sont plus dormants, leurs exemptions de classement ont été
    // retirées avec — classer un gabarit n'est plus un cas particulier pour eux.)
    const EXEMPTIONS: Readonly<Record<string, ReadonlyArray<string>>> = {
      "src/server/newsletter/retention.ts": ["newsletter-confirm-optin"],
      // Classement v2027 des gabarits par famille (`familles.ts`) : nomme les deux e-mails au client
      // de l'offre de priorité (plus émis) pour les ranger, sans les envoyer.
      "src/lib/email/v2027/familles.ts": ["garde-client-temoin", "garde-client-message"],
      // Rappels d'invitation arrêtés le 26/10/2026 (gabarit dormant) : ces deux fichiers le NOMMENT
      // sans l'envoyer — la règle de classement des envois (`verdict-envoi.ts`) et la constante lue
      // par le code des rappels, gardé tel quel (`relance-invitation.ts`).
      // A5a : le crochet « après l'accord du relais » nomme les deux gabarits de l'équipe pour
      // faire ses écritures ; leur émetteur (A5b) n'existe pas encore.
      "src/server/equipe/apres-envoi.ts": [
        "equipe-questionnaire-invitation",
        "equipe-page-en-ligne",
      ],
      // Libellés de la console des envois (`LIBELLE_TEMPLATE_EMAIL`) : un nom en clé, pas un appelant
      // (A5a : gabarits de l'équipe ; B3a1 : gabarit d'invitation des pages).
      "src/server/email/outbox-policy.ts": [
        "equipe-questionnaire-invitation",
        "equipe-page-en-ligne",
        "apporteur-page-invitation",
        // E7a : libellé de la file d'envoi, exigé par le type avant l'émetteur (E7b).
        "entreprise-demande-page-relance",
        "apporteur-page-precisions",
        "apporteur-page-en-ligne",
        // Offre de priorité (la PR 3990, 17/12/2026) : les deux e-mails au client ne sont plus émis
        // (aucun contrôle envers le client) ; leur libellé de console reste, gabarit conservé.
        "garde-client-temoin",
        "garde-client-message",
        // Règle « appel réel » (lot S3) : onze libellés de console, exigés par le type avant tout émetteur.
        ...NOMS_APPEL_TOUS,
      ],
      // B3a1 + B6a + F1a : `envois.ts` NOMME les gabarits de l'apporteur (type, listes) sans les émettre ;
      // les émetteurs arrivent avec B3a2, B6b et PUB-1b.
      "src/features/apporteurs-reseau/envois.ts": [
        "apporteur-page-invitation",
        "apporteur-page-precisions",
        "apporteur-page-en-ligne",
      ],
      // Console des apporteurs (CON-2b, #3095) : LIT `email_logs` pour afficher la dernière invitation
      // envoyée ; le nom est un filtre de lecture, pas un envoi.
      "src/features/apporteurs-reseau/page-equipe-console.ts": ["apporteur-page-invitation"],
      // Droit de lecture du corps d'un e-mail : NOMME le gabarit pour le classer, sans l'envoyer.
      "src/server/email/droit-corps-email.ts": ["apporteur-invitation-relance"],
      "src/server/email/verdict-envoi.ts": [
        "apporteur-invitation-relance",
        "apporteur-page-invitation",
        // E7a : classé en sollicitation (opposition) avant que son émetteur (E7b) n'existe.
        "entreprise-demande-page-relance",
      ],
      "src/lib/commercial-application/relance-invitation.ts": ["apporteur-invitation-relance"],
    };
    // Lot 11-C1 : ces fichiers CLASSENT le gabarit d'accueil avant son émetteur (lot 11-C2).
    for (const f of [
      "src/lib/email/v2027/familles.ts",
      "src/lib/email/v2027/familles/apporteurs-recap.ts",
      "src/server/email/templates-reglables.ts",
      "src/server/email/droit-corps-email.ts",
      "src/server/email/verdict-envoi.ts",
    ]) {
      (EXEMPTIONS as Record<string, ReadonlyArray<string>>)[f] = [
        ...(EXEMPTIONS[f] ?? []),
        "apporteur-accueil",
      ];
    }
    const exempte = (fichier: string, nom: string): boolean =>
      Object.entries(EXEMPTIONS).some(
        ([f, noms]) => fichier.replace(/\\/g, "/").endsWith(f) && noms.includes(nom),
      );
    const fichiers = fichiersDeProduction();
    const sources = fichiers.map((f) => ({ f, texte: readFileSync(f, "utf8") }));
    // Coupés par l'interrupteur de financement : cités et dormants à la fois, par construction.
    // Idem pour l'interrupteur des e-mails écrits à la main.
    const reveilles = DORMANTS.filter(
      (nom) => !gabaritEnSommeil(nom) && !gabaritEteintParInterrupteur(nom),
    ).filter((nom) =>
      sources.some(({ f, texte }) => !exempte(f, nom) && texte.includes(`"${nom}"`)),
    );
    expect(
      reveilles,
      "ces gabarits sont cités par du code de production mais déclarés dormants dans le " +
        "catalogue d'aperçu : mettre le catalogue à jour (`source`), sinon il ment",
    ).toEqual([]);
  });

  it("la garde rougirait sur un nom fantôme — elle regarde bien du code", () => {
    const sources = fichiersDeProduction().map((f) => readFileSync(f, "utf8"));
    expect(sources.some((s) => s.includes('"gabarit-qui-n-existe-pas"'))).toBe(false);
  });
});
