/**
 * SIGNALEMENT DES VERDICTS ANTIVIRUS, appelé par `careers/clamav.ts` pour tous les circuits.
 *
 * Fichier infecté : une ligne de journal, et un message interne par circuit puis par heure, avec
 * le nombre de détections depuis le précédent. Antivirus muet : un message, puis « rétabli ».
 * Un message porte la signature et le circuit, jamais le nom du fichier ni la personne ;
 * l'identifiant interne du dossier est dans la ligne de journal, et dans le message seulement
 * pour un fichier gardé qu'il faut retrouver (`nommerDossier`).
 *
 * Aucune fonction ne lève. Interrupteur des messages : `SECURITE_ALERTES_ENABLED` (`alertes.ts`).
 */
import { prisma } from "@/lib/prisma";
import type { SourceFichier, VerdictAntivirus } from "@/server/careers/clamav";

import { actives, envoyer } from "./alertes";
import { ajouter, poserUneFois, prendre, raccourcir, seuilAtteint } from "./compteurs";

const HEURE_S = 3600;
const JOUR_S = 24 * HEURE_S;
/** Message non remis : délai avant un nouvel essai. */
const REPRISE_S = 300;
const LIGNES_PAR_HEURE = 300;

const SEUIL_MUET = 3;
const FENETRE_MUET_MS = 10 * 60_000;
const SILENCE_MUET_S = 6 * HEURE_S;

const PREFIXE = "securite:fichiers:";
/** Posée quand un message « ne répond pas » est parti : le retour sera annoncé. */
const CLE_MUET = `${PREFIXE}muet`;
const CLE_SILENCE_MUET = `${PREFIXE}silence-muet`;
const CLE_FENETRE_MUET = `${PREFIXE}fenetre:muet`;

/** Compteurs en panne : un message par heure et par circuit, tenu dans ce processus. */
const dernierSansCompteur = new Map<string, number>();

export async function signalerVerdict(
  verdict: VerdictAntivirus,
  origine: string | SourceFichier,
): Promise<void> {
  const source: SourceFichier = typeof origine === "string" ? { circuit: origine } : origine;
  try {
    if (verdict.issue === "infecte") {
      await journaliser(verdict.signature, source);
      if (actives()) await signalerInfecte(verdict.signature, source);
    }
    if (!actives()) return;
    if (verdict.issue !== "indisponible") await signalerRetour();
    // L'antivirus a répondu : ce fichier dépasse la taille qu'il accepte.
    else if (/size limit exceeded/i.test(verdict.raison)) {
      await signalerRetour();
      await signalerNonControle(
        "trop-gros",
        "Antivirus : fichier trop gros, non contrôlé",
        source.circuit,
      );
    }
    // Coupé en plein envoi : l'antivirus refuse ainsi un fichier trop gros, et sa réponse se perd
    // parfois avec la connexion. Ni une panne certaine, ni la preuve d'un retour. Une vraie panne
    // se voit aux connexions refusées ou sans réponse, comptées plus bas.
    else if (/^(read|write) (ECONNRESET|EPIPE)$/.test(verdict.raison)) {
      await signalerNonControle(
        "coupe",
        "Antivirus : envoi coupé, fichier non contrôlé (trop gros, ou antivirus interrompu)",
        source.circuit,
      );
    }
    // Une lecture impossible (disque, stockage distant) ne dit rien de l'antivirus.
    else if (!verdict.raison.startsWith("lecture :")) await signalerMuet();
  } catch {
    // Compteurs en panne : déjà signalés par `rate-limit.ts`.
  }
}

async function journaliser(signature: string, source: SourceFichier): Promise<void> {
  let cumul: number | null = null;
  try {
    const n = await ajouter(
      `${PREFIXE}journal:${Math.floor(Date.now() / (HEURE_S * 1000))}`,
      HEURE_S,
    );
    if (n > LIGNES_PAR_HEURE) {
      if (n % LIGNES_PAR_HEURE !== 1) return;
      cumul = n;
    }
  } catch {
    // Compteur muet : la ligne s'écrit quand même.
  }
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action: "securite.fichier.refuse",
        ...(source.dossier ? { targetType: source.dossier.type, targetId: source.dossier.id } : {}),
        changes: cumul
          ? { code: "cumul", nombre: cumul }
          : {
              code: "infecte",
              origine: source.circuit,
              signature,
              ...(source.conserve ? { conserve: true } : {}),
            },
      },
    });
  } catch {
    // Le journal n'empêche pas le message.
  }
}

async function signalerInfecte(signature: string, source: SourceFichier): Promise<void> {
  const origine = source.circuit;
  const kind = source.conserve
    ? "Fichier infecté reçu, conservé : ne pas l'ouvrir"
    : "Fichier reçu refusé par l'antivirus";
  const ou =
    source.nommerDossier && source.dossier
      ? { dossier: `${source.dossier.type} ${source.dossier.id}` }
      : {};
  const cleSilence = `${PREFIXE}silence:${origine}`;
  const cleCumul = `${PREFIXE}cumul:${origine}`;
  let nombre: number;
  try {
    await ajouter(cleCumul, JOUR_S);
    if (!(await poserUneFois(cleSilence, HEURE_S))) return;
    nombre = Math.max(1, await prendre(cleCumul));
  } catch {
    const dernier = dernierSansCompteur.get(origine);
    if (dernier !== undefined && Date.now() - dernier < HEURE_S * 1000) return;
    dernierSansCompteur.set(origine, Date.now());
    await envoyer(kind, null, { origine, signature, ...ou });
    return;
  }
  if (await envoyer(kind, null, { nombre, origine, signature, ...ou })) return;
  raccourcir(cleSilence, REPRISE_S);
  await ajouter(cleCumul, JOUR_S, nombre);
}

async function signalerMuet(): Promise<void> {
  if (!(await seuilAtteint(CLE_FENETRE_MUET, SEUIL_MUET, FENETRE_MUET_MS))) return;
  if (!(await poserUneFois(CLE_SILENCE_MUET, SILENCE_MUET_S))) return;
  if (await envoyer("Antivirus : ne répond pas", null, {})) {
    await ajouter(CLE_MUET, 7 * JOUR_S);
  } else {
    raccourcir(CLE_SILENCE_MUET, REPRISE_S);
  }
}

async function signalerRetour(): Promise<void> {
  if ((await prendre(CLE_MUET)) === 0) return;
  // Une nouvelle panne doit se signaler : le silence de six heures ne couvre que la précédente.
  raccourcir(CLE_SILENCE_MUET, REPRISE_S);
  raccourcir(CLE_FENETRE_MUET, 1);
  await envoyer("Antivirus : rétabli", null, {}, "warn");
}

/**
 * Contrôle demandé, antivirus sans réponse, fichier accepté quand même : une ligne de journal par
 * fichier (la marque, à repasser plus tard) et un message interne par circuit et par jour.
 * `dejaSignale` : le verdict a déjà envoyé son message (fichier trop gros), seule la marque reste.
 */
export async function signalerAccepteSansControle(
  circuit: string,
  cible?: { type: string; id: string },
  { dejaSignale = false }: { dejaSignale?: boolean } = {},
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action: "securite.fichier.non_controle",
        ...(cible ? { targetType: cible.type, targetId: cible.id } : {}),
        changes: { origine: circuit },
      },
    });
  } catch {
    // Le journal n'empêche pas le message.
  }
  try {
    if (!dejaSignale && actives()) {
      await signalerNonControle("accepte", "Antivirus : fichier accepté sans contrôle", circuit);
    }
  } catch {
    // Compteurs en panne : déjà signalés par `rate-limit.ts`.
  }
}

/** Fichier resté sans contrôle : un message par jour, par motif et par circuit. */
async function signalerNonControle(
  motif: "trop-gros" | "coupe" | "accepte",
  kind: string,
  circuit: string,
): Promise<void> {
  const cle = `${PREFIXE}silence-${motif}:${circuit}`;
  if (!(await poserUneFois(cle, JOUR_S))) return;
  const parti = await envoyer(kind, null, { origine: circuit }, "warn");
  if (!parti) raccourcir(cle, REPRISE_S);
}
