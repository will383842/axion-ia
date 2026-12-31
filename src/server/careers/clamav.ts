// ⚠️ PAS de `import "server-only"` : aucune raison d'interdire ce module à un
// script `tsx` (vérification manuelle de l'antivirus depuis un conteneur).

/**
 * CLIENT CLAMAV — protocole `INSTREAM` de clamd, sur TCP (2026-09-28).
 *
 * Le conteneur `axion-clamav` vit sur le réseau Docker privé « coolify », sans
 * port publié sur l'hôte. Le fichier lui est ENVOYÉ en flux (il n'a pas accès
 * au volume des CV) : `zINSTREAM\0`, puis des blocs `[longueur uint32 BE][données]`,
 * puis un bloc de longueur 0. Réponse : `stream: OK` ou `stream: <nom> FOUND`.
 *
 * 🔑 Trois issues, jamais deux. « Sain » et « infecté » sont des verdicts ;
 * « indisponible » (antivirus absent, délai, réponse illisible) N'EN EST PAS UN :
 * la vidéo reste en analyse et n'est JAMAIS montrée sans verdict. Une panne de
 * l'antivirus lue comme « sain » serait exactement la porte qu'il doit fermer.
 */

import { createReadStream, statSync } from "node:fs";
import { connect } from "node:net";

export type VerdictAntivirus =
  | { readonly issue: "sain" }
  | { readonly issue: "infecte"; readonly signature: string }
  | { readonly issue: "indisponible"; readonly raison: string };

/** Dossier auquel un fichier est rattaché. Sert au journal ; aux messages avec `nommerDossier`. */
export interface DossierFichier {
  readonly type:
    | "JobApplication"
    | "Submission"
    | "customer_review"
    | "collaborator_review"
    /** Les fichiers « à contrôler » (`securite/fichiers-a-controler.ts`). */
    | "PieceApporteur"
    | "ApporteurChangementIbanRib"
    | "ApporteurFactureRecue"
    | "TrainerDocument"
    | "OpcoSuiviMessage";
  readonly id: string;
}

export interface SourceFichier {
  readonly circuit: string;
  /** Vrai : le fichier est gardé quel que soit le verdict (dépôt d'un CV ou d'une photo). */
  readonly conserve?: true;
  readonly dossier?: DossierFichier;
  /** Fichier gardé à retrouver : le message porte le type et l'identifiant interne du dossier. */
  readonly nommerDossier?: true;
}

const HOTE = process.env.CLAMAV_HOST ?? "axion-clamav";
const PORT = Number(process.env.CLAMAV_PORT ?? 3310);
const DELAI_MS = 5 * 60 * 1000;

/** Volontairement sous les limites de l'antivirus lui-même, en flux comme par fichier. */
const LIMITE_PAR_DEFAUT_MO = 200;

/**
 * Taille maximale que l'antivirus est réputé LIRE en entier (`ANTIVIRUS_TAILLE_SURE_MO`). Il peut
 * répondre « sain » à un fichier qu'il n'a pas lu : au-delà, on ne lui demande pas, et il n'y a
 * pas de verdict. À ne relever qu'après avoir relevé les réglages de l'antivirus lui-même.
 */
export function limiteAnalyseOctets(): number {
  const mo = Number(process.env.ANTIVIRUS_TAILLE_SURE_MO);
  return (Number.isFinite(mo) && mo > 0 ? mo : LIMITE_PAR_DEFAUT_MO) * 1024 * 1024;
}

const AU_DELA: VerdictAntivirus = {
  issue: "indisponible",
  raison: "size limit exceeded (réglage ANTIVIRUS_TAILLE_SURE_MO)",
};

/**
 * Transmet le verdict au journal et aux messages internes, sans l'attendre : le
 * signalement ne retarde ni ne change jamais un verdict. Import à la demande,
 * pour que ce module reste léger dans un script.
 */
function signaler(verdict: VerdictAntivirus, origine: string | SourceFichier | null): void {
  if (origine === null) return;
  void import("@/server/securite/alertes-fichiers")
    .then((m) => m.signalerVerdict(verdict, origine))
    .catch(() => undefined);
}

/** Lit la réponse brute de clamd (pure, testée). */
export function lireReponseClamd(brut: string): VerdictAntivirus {
  const r = brut.replace(/\0/g, "").trim();
  if (/^stream: OK$/.test(r)) return { issue: "sain" };
  const trouve = /^stream: (.+) FOUND$/.exec(r);
  if (trouve) return { issue: "infecte", signature: trouve[1]!.slice(0, 200) };
  return { issue: "indisponible", raison: r ? r.slice(0, 200) : "réponse vide" };
}

/**
 * Même protocole `zINSTREAM`, sur des OCTETS en mémoire (ADR 0063, documents
 * du projet stockés en base : il n'y a pas de chemin à lire). Blocs de 1 Mo ;
 * mêmes trois issues ; `analyserFichier` est inchangé.
 *
 * `origine` à `null` : l'appelant transmet lui-même le verdict, pour pouvoir l'attendre.
 */
export function analyserOctets(
  octets: Uint8Array,
  delaiMs: number = DELAI_MS,
  origine: string | SourceFichier | null = "fichier reçu",
): Promise<VerdictAntivirus> {
  return new Promise((resolve) => {
    let fini = false;
    let reponse = "";
    const finir = (v: VerdictAntivirus) => {
      if (fini) return;
      fini = true;
      socket.destroy();
      signaler(v, origine);
      resolve(v);
    };
    if (octets.length > limiteAnalyseOctets()) {
      signaler(AU_DELA, origine);
      return resolve(AU_DELA);
    }
    const socket = connect({ host: HOTE, port: PORT });
    socket.setTimeout(delaiMs, () => finir({ issue: "indisponible", raison: "délai dépassé" }));
    socket.on("error", (e) => finir({ issue: "indisponible", raison: e.message }));
    socket.on("data", (d) => {
      reponse += d.toString("utf8");
      if (reponse.includes("\0")) finir(lireReponseClamd(reponse));
    });
    socket.on("end", () => finir(lireReponseClamd(reponse)));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const BLOC = 1024 * 1024;
      let position = 0;
      const ecrire = (): void => {
        while (position < octets.length && !fini) {
          const bloc = octets.subarray(position, Math.min(position + BLOC, octets.length));
          position += bloc.length;
          const entete = Buffer.alloc(4);
          entete.writeUInt32BE(bloc.length, 0);
          if (!socket.write(Buffer.concat([entete, bloc]))) {
            socket.once("drain", ecrire);
            return;
          }
        }
        if (!fini) socket.write(Buffer.alloc(4));
      };
      ecrire();
    });
  });
}

/** Un fichier du disque : seules les vidéos de candidature passent par ici. */
export function analyserFichier(
  chemin: string,
  origine: string = "vidéo de candidature",
): Promise<VerdictAntivirus> {
  return new Promise((resolve) => {
    let fini = false;
    let reponse = "";
    const finir = (v: VerdictAntivirus) => {
      if (fini) return;
      fini = true;
      socket.destroy();
      signaler(v, origine);
      resolve(v);
    };
    const limite = limiteAnalyseOctets();
    // Taille illisible : la lecture du flux dira l'erreur.
    if ((statSync(chemin, { throwIfNoEntry: false })?.size ?? 0) > limite) {
      signaler(AU_DELA, origine);
      return resolve(AU_DELA);
    }
    const socket = connect({ host: HOTE, port: PORT });
    socket.setTimeout(DELAI_MS, () => finir({ issue: "indisponible", raison: "délai dépassé" }));
    socket.on("error", (e) => finir({ issue: "indisponible", raison: e.message }));
    socket.on("data", (d) => {
      reponse += d.toString("utf8");
      if (reponse.includes("\0")) finir(lireReponseClamd(reponse));
    });
    socket.on("end", () => finir(lireReponseClamd(reponse)));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const flux = createReadStream(chemin, { highWaterMark: 1024 * 1024 });
      flux.on("data", (bloc) => {
        const b = typeof bloc === "string" ? Buffer.from(bloc) : bloc;
        const entete = Buffer.alloc(4);
        entete.writeUInt32BE(b.length, 0);
        if (!socket.write(Buffer.concat([entete, b]))) {
          flux.pause();
          socket.once("drain", () => flux.resume());
        }
      });
      flux.on("error", (e) => finir({ issue: "indisponible", raison: `lecture : ${e.message}` }));
      flux.on("end", () => socket.write(Buffer.alloc(4)));
    });
  });
}

/**
 * Même protocole `zINSTREAM`, sur un FLUX d'octets (bibliothèque de fichiers,
 * Candidatures unifiées L4, ADR 0065) : l'objet est lu dans R2 et passé à
 * clamd morceau par morceau, SANS rien poser sur le disque ni tout charger en
 * mémoire. Mêmes trois issues ; une erreur de lecture du flux est
 * « indisponible », jamais « sain ». Les fonctions ci-dessus sont inchangées.
 */
export function analyserFlux(
  flux: AsyncIterable<Uint8Array>,
  delaiMs: number = DELAI_MS,
  origine: string | SourceFichier = "fichier reçu",
): Promise<VerdictAntivirus> {
  return new Promise((resolve) => {
    let fini = false;
    let reponse = "";
    const finir = (v: VerdictAntivirus) => {
      if (fini) return;
      fini = true;
      socket.destroy();
      signaler(v, origine);
      resolve(v);
    };
    const socket = connect({ host: HOTE, port: PORT });
    socket.setTimeout(delaiMs, () => finir({ issue: "indisponible", raison: "délai dépassé" }));
    socket.on("error", (e) => finir({ issue: "indisponible", raison: e.message }));
    socket.on("data", (d) => {
      reponse += d.toString("utf8");
      if (reponse.includes("\0")) finir(lireReponseClamd(reponse));
    });
    socket.on("end", () => finir(lireReponseClamd(reponse)));
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      void (async () => {
        try {
          const limite = limiteAnalyseOctets();
          let envoyes = 0;
          for await (const bloc of flux) {
            if (fini) return;
            envoyes += bloc.byteLength;
            // Avant la fin de l'envoi : aucun « sain » possible sur un fichier coupé.
            if (envoyes > limite) return finir(AU_DELA);
            const b = Buffer.from(bloc.buffer, bloc.byteOffset, bloc.byteLength);
            const entete = Buffer.alloc(4);
            entete.writeUInt32BE(b.length, 0);
            if (!socket.write(Buffer.concat([entete, b]))) {
              await new Promise<void>((r) => {
                socket.once("drain", () => r());
                socket.once("close", () => r());
              });
            }
          }
          if (!fini) socket.write(Buffer.alloc(4));
        } catch (e) {
          finir({ issue: "indisponible", raison: `lecture : ${(e as Error).message}` });
        }
      })();
    });
  });
}

export interface VersionAntivirus {
  readonly moteur: string;
  /** `null` : l'antivirus n'a pas dit de quand datent ses signatures. */
  readonly signaturesLe: Date | null;
}

const AGE_MAX_SIGNATURES_MS = 48 * 3600 * 1000;

/** Réponse à `zVERSION` : `ClamAV <moteur>/<numéro>/<date>` (date lue en UTC). Pure, testée. */
export function lireVersionClamd(brut: string): VersionAntivirus | null {
  const m = /^ClamAV ([^/\s]+)(?:\/\d+\/(.+))?$/.exec(brut.replace(/\0/g, "").trim());
  if (!m) return null;
  const date = m[2] ? new Date(`${m[2].trim()} UTC`) : null;
  return {
    moteur: m[1]!,
    signaturesLe: date && !Number.isNaN(date.getTime()) ? date : null,
  };
}

export function signaturesTropVieilles(le: Date, maintenant: Date = new Date()): boolean {
  return maintenant.getTime() - le.getTime() > AGE_MAX_SIGNATURES_MS;
}

/** `null` : l'antivirus n'a pas répondu. Ne lève jamais. */
export function versionAntivirus(delaiMs = 5000): Promise<VersionAntivirus | null> {
  return new Promise((resolve) => {
    let fini = false;
    let reponse = "";
    const finir = (v: VersionAntivirus | null) => {
      if (fini) return;
      fini = true;
      socket.destroy();
      resolve(v);
    };
    const socket = connect({ host: HOTE, port: PORT });
    socket.setTimeout(delaiMs, () => finir(null));
    socket.on("error", () => finir(null));
    socket.on("data", (d) => {
      reponse += d.toString("utf8");
      if (reponse.includes("\0")) finir(lireVersionClamd(reponse));
    });
    socket.on("end", () => finir(lireVersionClamd(reponse)));
    socket.on("connect", () => socket.write("zVERSION\0"));
  });
}
