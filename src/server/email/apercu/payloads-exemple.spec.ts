/**
 * L'aperçu affiche-t-il des gabarits COMPLETS, ou des gabarits troués ?
 *
 * ## Ce que ce fichier verrouille
 *
 * `PAYLOAD_EXEMPLE` est un objet unique qui alimente les 49 gabarits. Son
 * intérêt — un seul endroit à maintenir — est aussi son risque : rien n'oblige
 * un gabarit neuf à y trouver ses champs. Il rendrait alors un aperçu à trous,
 * et **personne ne le verrait**, puisqu'un `undefined` ne casse pas React, il
 * disparaît.
 *
 * ## 🔑 La garde est DÉRIVÉE, pas recopiée
 *
 * Elle ne porte aucune liste de champs. Elle relit les fichiers de gabarits,
 * en extrait les interfaces `Payload`, et confronte chaque champ NON optionnel
 * à l'objet. Un champ renommé, un gabarit ajouté, un `?` retiré : elle rougit
 * toute seule.
 *
 * ⚠️ C'est le contraire du motif qui a produit les trois oranges divergents de
 * ce dépôt — une valeur recopiée que rien ne reliait plus à sa source.
 *
 * ## Le compte est asserté, pas supposé
 *
 * Une garde qui parcourt des fichiers peut devenir verte en n'en lisant AUCUN :
 * mauvais dossier, glob qui ne matche plus, extension changée. Le nombre de
 * gabarits lus est donc vérifié explicitement — c'est le témoin qui distingue
 * « rien à signaler » de « je n'ai rien regardé ».
 */

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PAYLOAD_EXEMPLE, VARIANTES_EXEMPLE } from "./payloads-exemple";
import { renderEmailTemplate, EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";
import {
  GABARITS_FORMATEUR_INDEPENDANT,
  TEXTES_FORMATEUR,
} from "@/lib/email/templates/formateur-independant-textes";

const DOSSIER = join(process.cwd(), "src", "lib", "email", "templates");

/** Les fichiers qui ne sont pas des gabarits : la mise en page et le registre. */
// Les fichiers préfixés `_` sont des fragments partagés (`_layout`,
// `_infos-pratiques-formateur`), pas des gabarits : la règle est le préfixe,
// pas une liste à tenir. `index` est le registre.
const NON_GABARITS = new Set(["index"]);

function gabarits(): ReadonlyArray<{ nom: string; source: string }> {
  return readdirSync(DOSSIER)
    .filter((f) => f.endsWith(".tsx"))
    .map((f) => f.replace(/\.tsx$/, ""))
    .filter((n) => !NON_GABARITS.has(n) && !n.startsWith("_") && !n.endsWith(".spec"))
    .map((nom) => ({ nom, source: readFileSync(join(DOSSIER, `${nom}.tsx`), "utf8") }));
}

/**
 * Les champs déclarés par l'interface `Payload` d'un gabarit.
 *
 * Rend `null` quand aucune interface n'est trouvée — un gabarit peut
 * légitimement n'en avoir aucune (payload vide). On distingue ce cas de
 * « interface trouvée mais vide », qui serait suspect.
 */
function champsDeclares(source: string): ReadonlyArray<{ nom: string; optionnel: boolean }> | null {
  const bloc = /(?:interface|type)\s+\w*Payload\w*\s*(?:=\s*)?\{([\s\S]*?)\n\}/.exec(source);
  // `bloc?.[1]` et non `bloc` seul : en mode strict, le groupe capturant est
  // `string | undefined`. Le tester ici évite deux assertions plus bas.
  if (!bloc?.[1]) return null;
  const champs: Array<{ nom: string; optionnel: boolean }> = [];
  for (const ligne of bloc[1].split("\n")) {
    const m = /^\s*(?:readonly\s+)?([A-Za-z_]\w*)(\??):/.exec(ligne);
    if (m?.[1]) champs.push({ nom: m[1], optionnel: m[2] === "?" });
  }
  return champs;
}

describe("le jeu de données d'exemple couvre tous les gabarits", () => {
  const tous = gabarits();

  it("lit bien les gabarits — sinon la garde serait verte en ne regardant rien", () => {
    // 🔴 Le témoin qui distingue « rien à signaler » de « je n'ai rien lu ».
    // Si ce nombre change parce qu'un gabarit a été ajouté, mettre le chiffre à
    // jour est le bon geste — le baisser pour faire passer la garde ne l'est pas.
    expect(tous.length, "aucun gabarit lu : le dossier a changé de nom ?").toBeGreaterThan(0);
    // 47 sur `main` (le tunnel Facebook en a apporté deux) + `candidature-reponse`
    // apporté par ce lot. Le chiffre est relevé de la MESURE, jamais deviné : le
    // compter à la main aurait raté les gabarits arrivés sur `main` pendant que
    // cette branche vivait.
    // 🔴 2026-09-05 — RELEVÉ À 51, et le chemin pour y arriver mérite d'être
    // écrit : la garde était DÉJÀ ROUGE à 50 avant ce lot. `piece-exemplaire-signe`
    // (lot A) a été ajouté sans relever ce compteur ni déclarer son champ
    // `libellePiece` ci-dessous. Le rappel de la veille (ADR 0048 §4.3) fait le
    // 51ᵉ. Deux gabarits, un seul chiffre — c'est exactement ce que cette garde
    // existe pour attraper, et elle l'a attrapé.
    // 🔴 2026-09-10 — RELEVÉ À 52 : `autofacture-transmission` (lot 2 de
    // l'autofacturation). Ses trois champs sont déclarés ci-dessous — c'est la
    // garde suivante qui l'a exigé, et elle avait raison : un aperçu troué se
    // découvre en réunion, pas en test.
    // 🔴 2026-09-12 — RELEVÉ À 53 : `formateur-contrat-travail`, le message qui
    // envoie un salarié lire et signer son contrat. Sa pièce était produite,
    // signable et lisible depuis son espace — et RIEN ne l'y envoyait. Le
    // lecteur existait, personne ne lui indiquait le chemin.
    // 🔴 2026-09-15 — RELEVÉ À 54 : `formateur-contresignature`, la demande de
    // contresignature de l'émargement. Son champ `demiJournees` est déclaré
    // ci-dessous.
    // 🔴 2026-09-19 — RELEVÉ À 55 : `apporteur-invitation-appel`, l'invitation
    // à l'échange de 15 minutes envoyée depuis la console. Son champ
    // `calendlyUrl` est déclaré ci-dessous.
    // 🔴 2026-09-21 — RELEVÉ À 56 : `apporteur-echange`, la confirmation et
    // les deux rappels de l'échange du candidat. ⚠️ UN SEUL de plus, pour TROIS
    // noms de job : ce compteur lit des FICHIERS de gabarit, pas des envois —
    // le même fichier sert les trois moments, comme `appel-rappel` le fait déjà
    // côté client. Attendre 58 ici serait une erreur de lecture du compteur.
    // 🔴 2026-09-24 — RELEVÉ À 57 : `guide-ia-envoi` (lot L2), le guide IA
    // envoyé à la demande. Son champ `downloadToken` est déclaré ci-dessous.
    // 🔴 2026-09-27 — RELEVÉ À 58 : `apporteur-invitation-relance`, les rappels
    // J+3 / J+7 de l'invitation à l'échange. Ses champs requis (`calendlyUrl`)
    // ont déjà une valeur d'exemple, et `etape` y vaut « j2 » : le gabarit rend
    // alors le premier rappel.
    // 🔴 2026-09-28 — RELEVÉ À 59 : `apporteur-issue-echange`, l'issue de
    // l'échange apporteur (absent, retenu, non retenu). UN fichier pour TROIS
    // noms de job, comme `apporteur-echange`. Ses champs sont tous facultatifs.
    // 🔴 2026-09-29 — RELEVÉ À 60 : `preavis-sous-traitants`, le préavis de
    // 30 jours aux clients actifs avant l'enregistrement des visioconférences
    // (chantier visio). Ses deux champs sont facultatifs : l'aperçu sans charge
    // utile nomme la SSOT et la date du jour + 30 jours.
    // 🔴 2026-09-29 — RELEVÉ À 61 : `rencontre-invitation`, l'invitation à un
    // rendez-vous de visio créé dans la console (chantier visio, PR 4). Ses
    // champs sont tous facultatifs.
    // 🔴 2026-09-29 — RELEVÉ À 62 : `rdv-salon`, la confirmation et les rappels
    // J-2 / J-1 d'un rendez-vous pris pour un salon (GOFAB). UN fichier pour
    // TROIS noms de job. Ses champs sont tous facultatifs.
    // 🔴 2026-09-30 — RELEVÉ À 63 : `visio-email-suivi`, l'e-mail de suivi
    // d'un rendez-vous client (chantier visio, PR 7). Ses champs sont tous
    // facultatifs : l'aperçu sans charge utile dit « Bonjour, » et l'objet par
    // défaut.
    // 🔴 2026-10-01 — RELEVÉ À 64 : `questionnaire-reponses-recues`, l'e-mail
    // INTERNE « un client a répondu au questionnaire en ligne ». Ses champs sont
    // tous facultatifs.
    // 🔴 2026-10-04 — RELEVÉ À 66 : `facture-pieces-remboursement-opco` (lot
    // A8c), la facture acquittée et le certificat de réalisation remis à
    // l'entreprise pour son remboursement OPCO (champs tous facultatifs), puis
    // `opco-suivi-entreprise` (lot A8), le dossier à déposer envoyé à
    // l'entreprise et ses relances.
    // 🔴 2026-10-05 — RELEVÉ À 67 : `apporteur-demarrage`, les e-mails du réseau
    // d'apporteurs en démarrage manuel (UN fichier, onze noms de job). Ses champs
    // sont tous facultatifs.
    // 🔴 2026-10-05 — RELEVÉ À 68 : `apporteur-declaration-recue`, l'alerte INTERNE
    // « une entreprise est déclarée par un apporteur ». Ses champs sont tous facultatifs.
    // 🔴 2026-10-08 — RELEVÉ À 69 : `apporteur-attribution-confirmee`, l'e-mail à l'apporteur
    // « attribution confirmée / protection prolongée » (contrat 2.3, art. 3.2 et 3.4). Ses
    // champs sont tous facultatifs. (2026-11-27 : `dateValidation`, facultatif lui aussi, ne
    // change pas le compte : même gabarit.)
    // 🔴 2026-10-09 — RELEVÉ À 70 : `apporteur-lien-espace`, le lien de l'espace renvoyé à
    // l'apporteur depuis « Retrouver mon espace ». Ses champs sont tous facultatifs.
    // 🔴 2026-10-16 — RELEVÉ À 71 : `recueil-besoin` (chantier QNC, lot L03), le
    // questionnaire de recueil du besoin envoyé à l'entreprise (premier envoi et
    // relances, UN fichier). Ses champs sont tous facultatifs.
    // 🔴 2026-10-17 — RELEVÉ À 76 : chantier QNC, L04 — `qualiopi-liste-stagiaires`
    // (liste demandée à l'entreprise), `qualiopi-adaptation-stagiaire` et
    // `qualiopi-adaptation-formateur` (aménagements), champs tous facultatifs ; et L09 —
    // `reclamation-accuse` et `reclamation-reponse`, champs déclarés dans `PAYLOAD_EXEMPLE`.
    // 🔴 2026-10-19 — RELEVÉ À 78 : chantier QNC, NC6 (lot présence 1/3) —
    // `qualiopi-presence-confirmation` (avec sa relance, UN fichier) et
    // `qualiopi-presence-entreprise`. Champs tous facultatifs ; `lienPresence`
    // a sa valeur d'exemple.
    // RELEVÉ À 79 (2026-10-24) : `questionnaire-avant-audit`, le lien du questionnaire de pré-audit
    // envoyé par clic de Will. Champs tous facultatifs.
    // RELEVÉ À 81 (2026-10-26) : `questionnaire-avant-audit-relance` et
    // `questionnaire-avant-audit-confirmation`, le suivi du questionnaire (enfilés par le
    // balayage du worker seulement). Champs tous facultatifs.
    // RELEVÉ À 82 (2026-10-29) : `relance-devis-client` (lot B9). Champs facultatifs sauf `numero` et `destinataireNom`, déjà au jeu d'exemple.
    // RELEVÉ À 83 (2026-10-29) : `questionnaire-relance-equipe`, brouillon au dirigeant (lot B10).
    // Champs tous facultatifs.
    // RELEVÉ À 84 (2026-11-04) : `devis-signe-a-contresigner`, notification INTERNE « devis signé
    // par le client ». Champs tous facultatifs.
    // RELEVÉ À 85 (2026-11-06) : `devis-commande-confirmation`, confirmation de commande au client
    // (CGV 5.2). Quatre champs de montants/CGV ajoutés au jeu d'exemple.
    // RELEVÉ À 86 (2026-11-07) : `devis-code-signature`, code à usage unique pour signer un devis
    // (lot 4 bis). Aucun champ requis : le code et la durée viennent de `valeurs`, remplis au rendu.
    // RELEVÉ À 87 (2026-11-14) : `alerte-demande-client`, doublon e-mail INTERNE d'une demande de
    // client (alertes clients, PR B). Champs tous facultatifs.
    // RELEVÉ À 88 (2026-11-15) : `recap-demandes-clients`, récap quotidien INTERNE des demandes de
    // clients (alertes clients, PR C). Champs tous facultatifs.
    // RELEVÉ À 90 (2026-11-25) : `entreprise-information-coordonnees` et
    // `apporteur-presentation-recue-rendez-vous` (apporteurs, lot 7a) : deux fichiers NEUFS, NON
    // BRANCHÉS (absents du registre et du catalogue). Champs tous facultatifs.
    // RELEVÉ À 92 (2026-11-25) : `apporteur-resiliation-notifiee` et `apporteur-resiliation-effective`
    // (lot L1a, sans émetteur). Champs tous facultatifs ; `fondement`, `notifieeLe`, `effetLe`
    // et `miseEnDemeureLe` ont leur valeur d'exemple.
    // RELEVÉ À 93 : `apporteur-presentation-non-retenue`, l'e-mail à l'apporteur « entreprise non
    // retenue ». Champs tous facultatifs.
    // RELEVÉ À 94 : `apporteur-compte` (lot 2 changement de compte bancaire, sans émetteur ; un
    // fichier, cinq gabarits). Champs tous facultatifs.
    // RELEVÉ À 95 : `apporteur-releve-mensuel` (relevé mensuel, lot 2, gabarit dormant sans
    // émetteur). Champs tous facultatifs.
    // RELEVÉ À 96 : `apporteur-file-attente` (PR E #2464, sans émetteur avant la PR F). Ses trois
    // champs sont déclarés dans `payloads-exemple.ts`.
    // RELEVÉ À 97 : `apporteur-avenant` (lot S4 #2512, un fichier, trois gabarits, sans émetteur
    // avant le lot S3). Champs déclarés dans `payloads-exemple.ts`.
    // RELEVÉ À 98 : `apporteur-proposition-ecartee` (apporteurs, lot L4a) : un rendez-vous proposé
    // a été écarté, le motif est transmis à l'apporteur. Champs tous facultatifs.
    // RELEVÉ À 99 : `apporteur-photo` (lot 39, PR 6), « photo à refaire » ; champs `prenom` et `motif` facultatifs.
    // RELEVÉ À 100 : `apporteur-coordonnees-corrigees` (apporteurs, lot L8), adresse e-mail corrigée depuis la console ;
    // champs `prenom`, `pourAdresse`, `autreAdresse` et `demandeCompteAnnulee` facultatifs.
    // RELEVÉ À 104 : `apporteur-demande-avis`, `avis-demande-client`, `avis-refuse`, `avis-publie` (chantier Avis, L8) ; champs tous facultatifs.
    // RELEVÉ À 105 : `apporteur-demande-via-page` (pages des collaborateurs, E4a) ; champs requis `prenom`, `avecCoordonnees`, `recueLe`, `demandeId`.
    // RELEVÉ À 106 : `apporteur-challenge-annonce` (annonce d'un challenge, fiche A2) ; champs tous facultatifs.
    // RELEVÉ À 107 : `equipe-collaborateur` (deux gabarits dans un fichier ; pages des collaborateurs, A5a) ;
    // champs `prenom`, `lien`, `expireLe`, `inviteId`, `memberId` ; `lienExemple` et `jetonHash` facultatifs.
    // RELEVÉ À 108 : `apporteur-page-invitation` (pages des collaborateurs, B3a1) ; champs tous facultatifs.
    // RELEVÉ À 109 : `apporteur-page-precisions` (pages des collaborateurs, B6a) ; champs tous facultatifs.
    // RELEVÉ À 109 : `apporteur-page-en-ligne` (pages des collaborateurs, F1a) ; champ `adresse` exigé, les autres facultatifs.
    // RELEVÉ À 110 : fusion B6a + F1a (deux gabarits ajoutés en parallèle).
    // RELEVÉ À 111 : `entreprise-demande-page-relance` (pages des collaborateurs, E7a) ; champs requis : aucun hors `etape`, `submissionId`, `recueLe` déjà connus.
    // RELEVÉ À 112 : `apporteur-apres-echange` (chantier e-mail après l'échange) ; nouveau champ `demandeUrl`
    // (exemple déclaré), les autres (`piecesJointes`, `rappel`, `motPersonnel`, `contactName`) étant facultatifs.
    // RELEVÉ À 113 : `apporteur-page-refusee` (refus d'une page d'apporteur depuis la console) ; champs tous facultatifs.
    // RELEVÉ À 114 : `apporteur-reservation` (lot 2 de la déclaration, trois gabarits dans un fichier) ; champs tous facultatifs.
    // RELEVÉ À 115 : `apporteur-email` (changement d'adresse e-mail, lot 1 du plan 2026-12-12, un fichier, cinq
    // gabarits, sans émetteur avant le lot 2). Champs tous facultatifs ; leurs valeurs d'exemple sont déclarées.
    // RELEVÉ À 116 : `demande-garde` (lot L5, huit gabarits dans un fichier) ; champs tous facultatifs, valeurs d'exemple déclarées.
    // RELEVÉ À 117 : `demande-appel` (règle « appel réel », lot S3, onze gabarits dormants dans un fichier) ; la charge
    // exige `v: 1` (échec franc sinon), les autres champs ont leur exemple déclaré.
    // RELEVÉ À 118 : `questionnaire-cadrage-recu` (L5c) ; champs tous facultatifs.
    // RELEVÉ À 119 : `session-changement` (L5d, deux gabarits dans un fichier, sans émetteur) ; champs
    // facultatifs, mais `cas` et `changements` ont leur valeur d'exemple (le rendu échoue sans eux).
    // RELEVÉ À 120 : `email-manuel` (message écrit à la main) ; tous ses champs sont facultatifs.
    // RELEVÉ À 121 : `espace-client-acces` (espace client, lot L3, deux gabarits dans un fichier, sans émetteur) ;
    // son seul champ requis, `lienEspaceClient`, a sa valeur d'exemple.
    // RELEVÉ À 122 : `apporteur-prime-validee` (prime de challenge validée, éteint) ; champs tous facultatifs.
    // RELEVÉ À 123 : `apporteur-accueil` (accueil après la contresignature, lot 11-C1) ; champs tous facultatifs.
    expect(tous.length).toBe(123);
  });

  it.each(tous.map((g) => g.nom))("%s : tous ses champs requis ont une valeur d'exemple", (nom) => {
    const g = tous.find((x) => x.nom === nom);
    const champs = champsDeclares(g!.source);
    if (champs === null) return; // pas d'interface Payload : rien à couvrir

    const requisManquants = champs
      .filter((c) => !c.optionnel)
      .filter((c) => !(c.nom in PAYLOAD_EXEMPLE))
      .map((c) => c.nom);

    expect(
      requisManquants,
      `« ${nom} » déclare ${requisManquants.join(", ")} sans valeur d'exemple : ` +
        `son aperçu s'afficherait troué, en silence. Ajoute ces champs à PAYLOAD_EXEMPLE.`,
    ).toEqual([]);
  });

  /**
   * L'aperçu RENDU, pas seulement les champs déclarés.
   *
   * 🔴 La garde au-dessus vérifie qu'aucun champ requis ne MANQUE. Elle ne dit
   * rien de son TYPE — et c'est par là que le défaut est passé : `fteRecovered`
   * valait la chaîne « 0,4 ETP », `savedEurPerYear` la chaîne « 18 000 € », et
   * `roi-report` les passe à `Intl.NumberFormat`. La console affichait donc,
   * en toutes lettres, « 320 heures par an, soit NaN temps plein récupéré » et
   * « Votre estimation : 0 € par an ».
   *
   * Trois autres s'y ajoutaient : « [INFO] Alerte Qualiopi — undefined » faute
   * de `titre`/`code`/`niveau`, et « valable jusqu'au valable jusqu'au 30
   * septembre 2026 » parce que le libellé de date portait déjà la phrase que le
   * gabarit écrit lui-même.
   *
   * Aucun test ne les voyait : ils se lisaient à l'œil, dans la console. On
   * rend donc TOUS les aperçus du registre pour de vrai, et on refuse les trous.
   *
   * ⚠️ « du registre », pas « des fichiers » : `EMAIL_TEMPLATE_NAMES` en compte
   * DEUX de plus que le dossier n'a de fichiers — deux noms partagent le
   * composant d'un autre gabarit. Le chiffre était écrit en dur ici, et il
   * désignait le registre pendant que l'assertion voisine comptait les
   * fichiers : deux ensembles différents sous le même nombre.
   */
  it("aucun aperçu ne montre de trou (undefined, NaN, [object Object])", async () => {
    const troues: string[] = [];
    for (const nom of EMAIL_TEMPLATE_NAMES) {
      const r = await renderEmailTemplate(nom, "fr", { ...PAYLOAD_EXEMPLE });
      const visible = `${r.subject} ${r.text}`;
      const trous = ["undefined", "NaN", "[object Object]"].filter((t) => visible.includes(t));
      if (trous.length > 0) troues.push(`${nom} → ${trous.join(", ")}`);
    }
    expect(
      troues,
      "un aperçu de la console affiche un trou : c'est la première chose que " +
        "Will voit du gabarit, et un « NaN » y discrédite tout le reste.",
    ).toEqual([]);
    // Rendre tout le registre dépasse les 5 s par défaut de Vitest.
  }, 60_000);

  /**
   * Les e-mails aux formateurs écrivent leurs valeurs entre [crochets] : un crochet sans valeur reste visible
   * à l'aperçu. On rend chaque `formateur-*` : l'aperçu par défaut, chaque variante d'aperçu et chaque étape.
   * Dérivé des textes : un crochet neuf sans valeur d'exemple rougit ici.
   */
  it("aucun e-mail aux formateurs ne montre un [crochet], quelle que soit l'étape", async () => {
    const noms = EMAIL_TEMPLATE_NAMES.filter((n) => n.startsWith("formateur-"));
    for (const g of GABARITS_FORMATEUR_INDEPENDANT) expect(noms).toContain(g);
    const restants: string[] = [];
    for (const nom of noms) {
      const etapes = Object.entries(TEXTES_FORMATEUR).find(([g]) => g === nom)?.[1].variantes ?? [];
      const cas: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
        ["par défaut", {}],
        ...Object.entries(VARIANTES_EXEMPLE[nom] ?? {}),
        ...etapes.map((_, i) => [`étape ${i + 1}`, { etape: i + 1 }] as const),
      ];
      for (const [libelle, plus] of cas) {
        const r = await renderEmailTemplate(nom, "fr", { ...PAYLOAD_EXEMPLE, ...plus });
        // Sans les styles ni les commentaires Outlook (« [if mso] »), qui portent leurs propres crochets.
        const corps = r.html.replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>/g, " ");
        const vus = `${r.subject}\n${corps}\n${r.text}`.match(/\[[^[\]]+\]/g) ?? [];
        if (vus.length > 0) restants.push(`${nom} (${libelle}) → ${[...new Set(vus)].join(" ")}`);
      }
    }
    expect(restants, "ajoute la valeur à `valeurs` dans payloads-exemple.ts").toEqual([]);
  }, 60_000);

  it("n'expose AUCUNE donnée réelle", () => {
    // Un aperçu de console qui afficherait un vrai prospect, ou un lien vers la
    // production, transformerait une page de documentation en fuite.
    // Exception unique : `signatureUrl`. Le gabarit n'affiche le bouton de signature que si le lien
    // est sur l'hôte du site (`lienSignatureValide`, hôte de `SITE_URL`) ; l'exemple y porte donc le domaine du site
    // avec un faux jeton lisible (`jeton-de-demonstration`), jamais un vrai jeton.
    const valeurs = [
      ...Object.entries(PAYLOAD_EXEMPLE),
      ...Object.entries(PAYLOAD_EXEMPLE["valeurs"] as Record<string, unknown>),
    ]
      .filter(([cle]) => cle !== "signatureUrl")
      .map(([, v]) => v)
      .filter((v): v is string => typeof v === "string")
      .join(" ");
    expect(String(PAYLOAD_EXEMPLE["signatureUrl"])).toMatch(
      /\/portail\/signer\/jeton-de-demonstration$/,
    );
    expect(valeurs, "un lien pointe vers la production").not.toMatch(/axion-ia\.com/);
    expect(valeurs, "une adresse e-mail réelle est utilisée").not.toMatch(
      /@(?!exemple\.invalid|example\.invalid)[\w.-]+\.(com|fr|net|org|eu)/,
    );
  });
});
