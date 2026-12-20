/**
 * Recoupement entre la fiche d'un apporteur et l'entreprise qu'il présente.
 *
 * Module PUR : il reçoit des valeurs déjà lues, ne lit rien en base et n'importe rien de serveur.
 * Il rend des CODES fermés, jamais une donnée personnelle.
 *
 *   · même e-mail, même téléphone (formes normalisées) ou même SIREN (les 9 premiers chiffres,
 *     qu'on reçoive un SIREN ou un SIRET) → `certain` ;
 *   · signal technique seul → `aExaminer`, jamais `certain`.
 *
 * Deux valeurs vides ou invalides ne sont jamais égales.
 */

import { normaliserTelephone } from "@/lib/telephone";

export type CodeMotif = "meme-email" | "meme-telephone" | "meme-siren" | "signal-technique";

/** Ce qui est connu d'un côté. L'e-mail arrive sous forme d'empreinte normalisée (déjà calculée par l'appelant). */
export interface CoordonneesRecoupement {
  emailHash: string | null;
  telephone: string | null;
  siren: string | null;
}

export interface ResultatRecoupement {
  certain: CodeMotif[];
  aExaminer: CodeMotif[];
}

/** Téléphone sous forme normalisée ; vide si absent. */
export function telephoneNormalise(v: string | null | undefined): string {
  const t = (v ?? "").trim();
  return t ? normaliserTelephone(t) : "";
}

/** Les 9 premiers chiffres d'un SIREN ou d'un SIRET ; vide si moins de 9 chiffres. */
export function sirenNormalise(v: string | null | undefined): string {
  const chiffres = (v ?? "").replace(/\D/g, "");
  return chiffres.length >= 9 ? chiffres.slice(0, 9) : "";
}

/** Deux SIREN (ou SIRET) désignent-ils la même entreprise ? Deux valeurs vides ou invalides ne sont jamais égales. */
export function memeSiren(a: string | null | undefined, b: string | null | undefined): boolean {
  return memeValeur(sirenNormalise(a), sirenNormalise(b));
}

function memeValeur(a: string | null | undefined, b: string | null | undefined): boolean {
  return !!a && !!b && a === b;
}

export function recouperApporteur(e: {
  apporteur: CoordonneesRecoupement;
  presentee: CoordonneesRecoupement;
  signalTechnique?: boolean;
}): ResultatRecoupement {
  const certain: CodeMotif[] = [];
  const aExaminer: CodeMotif[] = [];
  if (memeValeur(e.apporteur.emailHash, e.presentee.emailHash)) certain.push("meme-email");
  if (
    memeValeur(telephoneNormalise(e.apporteur.telephone), telephoneNormalise(e.presentee.telephone))
  )
    certain.push("meme-telephone");
  if (memeSiren(e.apporteur.siren, e.presentee.siren)) certain.push("meme-siren");
  if (e.signalTechnique === true) aExaminer.push("signal-technique");
  return { certain, aExaminer };
}
