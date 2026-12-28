/**
 * ALERTES INTERNES DE CONNEXION : `SECURITY_ALERT`, canal interne déjà en service. Rien ne part
 * vers la personne concernée.
 *
 * À appeler APRÈS la réponse (`journal-connexion.ts`). Aucune fonction ne lève. Un message ne
 * porte ni adresse électronique, ni adresse IP complète.
 *
 * `force` : le quota de la catégorie est partagé avec d'autres émetteurs ; les plafonds de ce
 * module le remplacent. `sync` : le rappel `after()` attend la fin de l'envoi.
 *
 * Interrupteur : `SECURITE_ALERTES_ENABLED=false` éteint les messages, pas le journal.
 */
import { notify } from "@/server/notifications";

import { ajouter, lire, poserUneFois, prendre, raccourcir, seuilAtteint } from "./compteurs";

const QUART_HEURE_MS = 15 * 60_000;
const HEURE_S = 3600;
const JOUR_S = 24 * HEURE_S;
/** Message non remis : délai avant un nouvel essai. */
const REPRISE_S = 300;

const SEUIL_COMPTE = 5;
const SEUIL_COMMUN = 30;
const SEUIL_SECOND_CODE = 3;
const RAFALES_PAR_JOUR = 6;
const APPAREILS_PAR_HEURE = 10;

const PREFIXE = "securite:connexion:";

export function actives(): boolean {
  return process.env.SECURITE_ALERTES_ENABLED !== "false";
}

function heureDeParis(): string {
  return new Date().toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });
}

/**
 * Vrai si le message est parti. `gravite` absente : celle de la catégorie. `warn` envoie le même
 * message Telegram, avec le son ; seul le signalement d'incident à Sentry n'a pas lieu.
 */
export async function envoyer(
  kind: string,
  reseau: string | null,
  details: Record<string, unknown>,
  gravite?: "warn",
): Promise<boolean> {
  try {
    const r = await notify({
      category: "SECURITY_ALERT",
      payload: {
        kind,
        ...(reseau ? { ip: reseau } : {}),
        details: { ...details, heure: heureDeParis() },
      },
      ...(gravite ? { severity: gravite } : {}),
      sync: true,
      force: true,
    });
    return r.ok && r.channels.telegram !== "failed";
  } catch {
    return false;
  }
}

/**
 * Un message par heure et par groupe, avec le nombre d'échecs du groupe depuis le précédent.
 * Silence, cumul et plafond du jour sont propres au groupe.
 */
async function envoyerAvecSilence(o: {
  groupe: string;
  kind: string;
  compte: string | null;
  reseau: string | null;
  parJour?: number;
}): Promise<void> {
  const cleSilence = `${PREFIXE}silence:${o.groupe}`;
  const cleCumul = `${PREFIXE}cumul:${o.groupe}`;
  const cleJour = `${PREFIXE}jour:${o.groupe}:${new Date().toISOString().slice(0, 10)}`;
  try {
    if (!(await poserUneFois(cleSilence, HEURE_S))) return;
    if (o.parJour && (await lire(cleJour)) >= o.parJour) return;

    const nombre = await prendre(cleCumul);
    const parti = await envoyer(o.kind, o.reseau, {
      nombre,
      ...(o.compte ? { compte: o.compte } : {}),
    });
    if (!parti) {
      raccourcir(cleSilence, REPRISE_S);
      await ajouter(cleCumul, JOUR_S, nombre);
      return;
    }
    await ajouter(cleJour, JOUR_S);
  } catch (err) {
    // Le silence a pu être posé sans message : il ne doit pas durer une heure.
    raccourcir(cleSilence, REPRISE_S);
    throw err;
  }
}

export interface EchecConnexion {
  /** `null` : aucun compte pour cette adresse, ou essai refusé avant la recherche du compte. */
  adminUserId: string | null;
  /** Mot de passe accepté, second code refusé. */
  secondCode: boolean;
  compte: string | null;
  reseau: string | null;
}

export async function evaluerEchec(e: EchecConnexion): Promise<void> {
  if (!actives()) return;
  try {
    if (e.adminUserId) {
      // Un groupe par compte et par nature : aucun autre message ne le retient.
      const groupe = `${e.secondCode ? "second-code" : "compte"}:${e.adminUserId}`;
      await ajouter(`${PREFIXE}cumul:${groupe}`, JOUR_S);
      const seuil = e.secondCode ? SEUIL_SECOND_CODE : SEUIL_COMPTE;
      if (await seuilAtteint(`${PREFIXE}fenetre:${groupe}`, seuil, QUART_HEURE_MS)) {
        await envoyerAvecSilence({
          groupe,
          kind: e.secondCode
            ? "Connexion console : second code refusé plusieurs fois"
            : "Connexion console : échecs répétés sur un compte",
          compte: e.compte,
          reseau: e.reseau,
          ...(e.secondCode ? {} : { parJour: RAFALES_PAR_JOUR }),
        });
      }
    }

    // Tous essais confondus, comptes existants compris.
    await ajouter(`${PREFIXE}cumul:rafale`, JOUR_S);
    if (await seuilAtteint(`${PREFIXE}fenetre:commun`, SEUIL_COMMUN, QUART_HEURE_MS)) {
      await envoyerAvecSilence({
        groupe: "rafale",
        kind: "Connexion console : échecs répétés",
        compte: null,
        reseau: e.reseau,
        parJour: RAFALES_PAR_JOUR,
      });
    }
  } catch {
    // Redis muet : pas d'alerte de rafale. La panne est déjà signalée par `rate-limit.ts`.
  }
}

export interface ConnexionReussie {
  adminUserId: string;
  appareilConnu: boolean;
  /** Réseau absent des connexions réussies récentes. */
  reseauNouveau: boolean;
  compte: string | null;
  reseau: string | null;
}

export async function evaluerConnexion(c: ConnexionReussie): Promise<void> {
  if (!actives()) return;
  if (!c.appareilConnu) {
    // Nouveaux appareils de CE compte dans l'heure.
    let nombre = 1;
    try {
      const heure = Math.floor(Date.now() / (HEURE_S * 1000));
      nombre = await ajouter(`${PREFIXE}appareil:${c.adminUserId}:${heure}`, HEURE_S);
    } catch {
      // Compteur muet : le message part quand même.
    }
    // Au-delà du plafond horaire, un message pour dix connexions.
    if (nombre > APPAREILS_PAR_HEURE && nombre % APPAREILS_PAR_HEURE !== 1) return;
    await envoyer(
      "Connexion console : nouvel appareil",
      c.reseau,
      { nombre, compte: c.compte },
      "warn",
    );
    return;
  }
  if (!c.reseauNouveau || !c.reseau) return;
  try {
    const cle = `${PREFIXE}reseau:${c.adminUserId}:${c.reseau}`;
    if (!(await poserUneFois(cle, JOUR_S))) return;
  } catch {
    // Compteur muet : le message part quand même.
  }
  await envoyer("Connexion console : nouveau réseau", c.reseau, { compte: c.compte }, "warn");
}
