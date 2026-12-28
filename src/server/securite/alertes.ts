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
import { redis } from "@/lib/redis";
import { notify } from "@/server/notifications";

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

function actives(): boolean {
  return process.env.SECURITE_ALERTES_ENABLED !== "false";
}

function heureDeParis(): string {
  return new Date().toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });
}

/** Vrai si le message est parti. */
async function envoyer(
  kind: string,
  reseau: string | null,
  details: Record<string, unknown>,
): Promise<boolean> {
  try {
    const r = await notify({
      category: "SECURITY_ALERT",
      payload: {
        kind,
        ...(reseau ? { ip: reseau } : {}),
        details: { ...details, heure: heureDeParis() },
      },
      sync: true,
      force: true,
    });
    return r.ok && r.channels.telegram !== "failed";
  } catch {
    return false;
  }
}

/** Fenêtre glissante : ajoute un échec, vrai si `seuil` est atteint. Garde au plus `seuil` entrées. */
async function seuilAtteint(nom: string, seuil: number): Promise<boolean> {
  const cle = `${PREFIXE}fenetre:${nom}`;
  const maintenant = Date.now();
  const pipe = redis.pipeline();
  pipe.zremrangebyscore(cle, 0, maintenant - QUART_HEURE_MS);
  pipe.zadd(cle, maintenant, `${maintenant}:${Math.random().toString(36).slice(2, 10)}`);
  pipe.zremrangebyrank(cle, 0, -(seuil + 1));
  pipe.zcard(cle);
  pipe.pexpire(cle, QUART_HEURE_MS);
  const r = await pipe.exec();
  return Number(r?.[3]?.[1] ?? 0) >= seuil;
}

async function incrementer(cle: string, dureeS: number): Promise<number> {
  const n = await redis.incr(cle);
  if (n === 1) await redis.expire(cle, dureeS);
  return n;
}

/** Un message par heure et par groupe, avec le nombre d'échecs depuis le précédent. */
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
  if ((await redis.set(cleSilence, "1", "EX", HEURE_S, "NX")) !== "OK") return;
  if (o.parJour && Number((await redis.get(cleJour)) ?? 0) >= o.parJour) return;

  const nombre = Number((await redis.get(cleCumul)) ?? 0);
  const parti = await envoyer(o.kind, o.reseau, {
    nombre,
    ...(o.compte ? { compte: o.compte } : {}),
  });
  if (!parti) {
    await redis.expire(cleSilence, REPRISE_S);
    return;
  }
  await redis.decrby(cleCumul, nombre);
  await incrementer(cleJour, JOUR_S);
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
    await incrementer(`${PREFIXE}cumul:rafale`, JOUR_S);
    const commun = await seuilAtteint("commun", SEUIL_COMMUN);

    if (e.adminUserId && e.secondCode) {
      const groupe = `second-code:${e.adminUserId}`;
      await incrementer(`${PREFIXE}cumul:${groupe}`, JOUR_S);
      // Son propre silence : les autres messages ne doivent pas le retenir.
      if (await seuilAtteint(groupe, SEUIL_SECOND_CODE)) {
        await envoyerAvecSilence({
          groupe,
          kind: "Connexion console : second code refusé plusieurs fois",
          compte: e.compte,
          reseau: e.reseau,
        });
      }
    }

    const compte =
      !!e.adminUserId &&
      !e.secondCode &&
      (await seuilAtteint(`compte:${e.adminUserId}`, SEUIL_COMPTE));
    if (compte || commun) {
      await envoyerAvecSilence({
        groupe: "rafale",
        kind: compte
          ? "Connexion console : échecs répétés sur un compte"
          : "Connexion console : échecs répétés",
        compte: compte ? e.compte : null,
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
    let nombre = 1;
    try {
      const heure = Math.floor(Date.now() / (HEURE_S * 1000));
      nombre = await incrementer(`${PREFIXE}appareil:${heure}`, HEURE_S);
    } catch {
      // Compteur muet : le message part quand même.
    }
    // Au-delà du plafond horaire, un message pour dix connexions.
    if (nombre > APPAREILS_PAR_HEURE && nombre % APPAREILS_PAR_HEURE !== 1) return;
    await envoyer("Connexion console : nouvel appareil", c.reseau, { nombre, compte: c.compte });
    return;
  }
  if (!c.reseauNouveau || !c.reseau) return;
  try {
    const cle = `${PREFIXE}reseau:${c.adminUserId}:${c.reseau}`;
    if ((await redis.set(cle, "1", "EX", JOUR_S, "NX")) !== "OK") return;
  } catch {
    // Compteur muet : le message part quand même.
  }
  await envoyer("Connexion console : nouveau réseau", c.reseau, { compte: c.compte });
}
