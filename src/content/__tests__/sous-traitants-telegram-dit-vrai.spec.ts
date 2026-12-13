/**
 * `D6-5-C2` — la page publique des sous-traitants affirmait une minimisation
 * que le code ne pratique pas.
 *
 * ## Le défaut
 *
 * `/sous-processeurs` déclarait, pour Telegram : « PII minimisée : e-mail
 * partiel `j****@acme.com`, initiales `J. D.`, téléphone partiel ».
 *
 * C'est vrai pour UNE catégorie — la demande RGPD, minimisée le 2026-08-20. Et
 * faux pour une quinzaine d'autres : formulaire de contact, demandes de devis,
 * d'audit et d'intervention, candidatures, invitations, rendez-vous Calendly.
 * Pour toutes celles-là, `notifications/format.ts` transmet `contactName`,
 * `contactEmail`, `contactPhone` et le message ENTIER, en clair, hors UE.
 *
 * ## Ce qui n'est PAS le défaut
 *
 * 🔑 Le comportement. `notifications/types.ts` documente ce choix comme
 * délibéré — « l'équipe doit pouvoir rappeler » — et c'est une décision
 * légitime du responsable de traitement. Le RGPD n'impose pas de minimiser ces
 * alertes ; il impose de DÉCLARER ce qui part (art. 13-14).
 *
 * Le défaut était donc de ne pas le dire. Une page légale est ce qu'un contrôle
 * lit en premier, et ce sur quoi une personne concernée fonde ses droits : une
 * affirmation fausse y coûte plus cher que le comportement qu'elle décrit mal.
 *
 * ## Ce que ce test garde
 *
 * Pas une formulation exacte — elle vieillira. La CORRESPONDANCE entre ce que
 * la page annonce et ce que le formateur envoie réellement : si un jour le code
 * se met à minimiser, ou si la page se remet à le prétendre, l'un des deux
 * rougit.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const RACINE = process.cwd();

function lire(...segments: string[]): string {
  return readFileSync(join(RACINE, ...segments), "utf-8");
}

/** L'entrée Telegram de la page publique, commentaires retirés. */
function declarationTelegram(): string {
  const source = lire("src", "content", "subprocessors.ts")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
  const debut = source.indexOf("Dubaï");
  expect(debut, "l'entrée Telegram doit exister").toBeGreaterThan(-1);
  // La fiche entière : du marqueur de localisation à la fin de l'objet.
  const fin = source.indexOf("},", debut);
  return source.slice(debut, fin);
}

describe("`D6-5-C2` — la page des sous-traitants dit vrai sur Telegram", () => {
  const fiche = declarationTelegram();

  it("🔴 elle n'affirme PLUS une minimisation générale", () => {
    // La formulation exacte qui était fausse. Un test sur la formulation
    // vieillirait mal en général — mais celle-ci est une affirmation précise et
    // datée, dont le retour serait une régression, pas une reformulation.
    expect(fiche).not.toMatch(/PII minimisée \(cf\. ADR 0010\)\s*:\s*email partiel/);
  });

  it("🔴 elle déclare ce qui part : prénom et initiale, ni e-mail ni téléphone", () => {
    // Depuis le 11/10/2026, c'est ce que le code fait. La page doit le dire —
    // c'est tout l'objet de l'article 13.
    expect(fiche).toMatch(/prénom et initiale du nom/);
    expect(fiche).toMatch(/Aucune adresse e-mail, aucun numéro de téléphone/);
    expect(fiche).not.toMatch(/EN CLAIR/);
  });

  it("elle distingue les DEUX régimes — le minimisé et le complet", () => {
    // 🔑 Sans cette distinction, la page basculerait dans l'excès inverse :
    // affirmer que TOUT part en clair effacerait la minimisation réellement
    // pratiquée sur les demandes RGPD, et ferait passer pour négligent un
    // traitement qui est soigné.
    expect(fiche).toMatch(/RGPD/);
    expect(fiche).toMatch(/minimis/i);
  });

  it("🔴 le formateur minimise BIEN — sinon la page ment dans l'autre sens", () => {
    // 🔑 Le témoin de la correspondance. Si quelqu'un réintroduit un jour une
    // coordonnée dans le formateur sans mettre la page à jour, celle-ci
    // deviendrait fausse : elle annoncerait une transmission plus étroite que
    // la réalité.
    const format = lire("src", "server", "notifications", "format.ts")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|[^:])\/\/.*$/gm, "$1");

    expect(format, "le nom passe par prénom + initiale").toMatch(
      /prenomEtInitialeDepuisNomComplet\(p\.contactName\)/,
    );
    expect(format, "aucun e-mail n'est rendu").not.toMatch(
      /p\.(contactEmail|inviteeEmail|email)\b/,
    );
    expect(format, "aucun téléphone n'est rendu").not.toMatch(/p\.(contactPhone|inviteePhone)\b/);
  });

  // Décision Will 15/10 : le salon « Clients » reçoit le contenu COMPLET des
  // demandes de clients. La page doit le DIRE (art. 13-14) — et le dire
  // seulement pour eux : les autres salons restent minimisés (test ci-dessus).
  it("🔴 elle déclare l'exception des demandes de clients — et le code la pratique", () => {
    expect(fiche).toMatch(/Exception : demandes de clients/);
    expect(fiche).toMatch(/contenu complet de la demande/);
    expect(fiche).toMatch(/Exception: client requests/);
    expect(fiche).toMatch(/full content of the request/);

    const clients = lire("src", "server", "notifications", "format-clients.ts");
    expect(clients, "le salon Clients porte l'e-mail").toMatch(/p\.(contactEmail|inviteeEmail)\b/);
    expect(clients, "et le téléphone").toMatch(/p\.(contactPhone|inviteePhone)\b/);
    expect(clients, "et le message intégral").toMatch(/bloc\("Message", p\.message\)/);
  });

  // Décision du fondateur 14/11/2026 : les salons dédiés (Calendly de tout type, presse,
  // investisseurs, avis, podcast, conférences) reçoivent aussi le détail complet. La fiche doit
  // le dire, et `format-detail.ts` doit le faire VRAIMENT — mêmes garde-fous que pour Clients.
  it("🔴 elle déclare le détail complet des autres salons dédiés — et le code le pratique", () => {
    expect(fiche).toMatch(/Autres exceptions : presse, investisseurs, invitations/);
    expect(fiche).toMatch(/rendez-vous pris sur Calendly, y compris ceux des candidats apporteurs/);
    expect(fiche).toMatch(/groupe privé réservé au fondateur/);
    expect(fiche).toMatch(/Other exceptions: press, investors, invitations/);
    expect(fiche).toMatch(/including those of business-introducer candidates and trainers/);
    expect(fiche).toMatch(/private group reserved to the founder/);

    const detail = lire("src", "server", "notifications", "format-detail.ts");
    expect(detail, "le salon dédié porte l'e-mail").toMatch(/p\.contactEmail\b/);
    expect(detail, "et le téléphone").toMatch(/p\.contactPhone\b/);
    expect(detail, "et le message intégral").toMatch(/bloc\("Message", p\.message\)/);
    expect(detail, "les rendez-vous Calendly passent par le détail complet").toMatch(
      /lignesDetailClient\(event\)/,
    );
  });

  // Décision du fondateur 14/11/2026 : chaque demande de client est doublée dans sa conversation
  // PRIVÉE avec le robot. Un nouveau destinataire de données : la fiche doit le dire.
  it("🔴 elle déclare le doublon dans la conversation privée — et le code le pratique", () => {
    expect(fiche).toMatch(/conversation privée du fondateur avec le robot/);
    expect(fiche).toMatch(/founder's private conversation with the bot/);

    const doublon = lire("src", "server", "notifications", "doublon-client.ts");
    expect(doublon, "le doublon porte l'e-mail").toMatch(/r\.email/);
    expect(doublon, "et le téléphone").toMatch(/r\.telephone/);
    expect(doublon, "et vise la conversation privée, sans repli").toMatch(
      /resolveConversationPrivee\(\)/,
    );
  });

  it("🔴 elle dit que les candidatures ne sont plus signalées — et le routage les coupe", () => {
    expect(fiche).toMatch(/plus signalées par Telegram/);
    expect(fiche).toMatch(/no longer reported on Telegram/);

    const routing = lire("src", "server", "notifications", "routing.ts");
    const debut = routing.indexOf("CATEGORIES_SANS_ALERTE:");
    const bloc = routing.slice(debut, routing.indexOf("]);", debut));
    for (const c of [
      "JOB_APPLICATION_RECEIVED",
      "VIDEO_EDITOR_APPLICATION_RECEIVED",
      "COMMERCIAL_APPLICATION_RECEIVED",
      "TRAINER_DOSSIER_RECU",
    ]) {
      expect(bloc, c).toContain(`"${c}"`);
    }
    // `APPORTEUR_REPLIED` est rallumée (2026-12-09) : salon « Message apporteur ».
    expect(bloc).not.toContain('"APPORTEUR_REPLIED"');
    // Les deux alertes que la fiche déclare encore existent : elles ne sont PAS coupées.
    expect(bloc).not.toContain('"TRAINER_CHANGEMENT_DEMANDE"');
    expect(bloc).not.toContain('"CANDIDAT_SELF_ERASED"');
    expect(fiche).toMatch(/compte bancaire ou adresse/);
    expect(fiche).toMatch(/bank account or address/);
  });

  it("la politique de confidentialité le dit aussi, en français et en anglais", () => {
    const legal = lire("src", "content", "legal.ts");
    expect(legal).toMatch(/Telegram de l'équipe reçoit le contenu complet de votre demande/);
    expect(legal).toMatch(/Telegram messaging receives the full content of your request/);
  });

  it("la minimisation RGPD, elle, existe VRAIMENT dans le code", () => {
    // L'autre moitié de la correspondance : la page annonce un régime minimisé
    // pour les demandes RGPD — il doit exister.
    const rgpd = lire("src", "server", "qualiopi", "portail", "rgpd-service.ts");
    expect(rgpd).toMatch(/redactName|traineeNomMasque/);
    expect(rgpd).toMatch(/redactEmail|traineeEmailMasque/);
  });
});
