// LOT 0-D — références figées de l'espace ACTUEL (« interrupteur V10 éteint = identique »).
//
// RÈGLE : régénérer une référence dans un lot V10 = REFUS. Une référence qui rougit dit que la page
// servie a changé : on corrige le code, on ne refait pas la référence. Seuls les lots dont le bloc
// l'écrit (ceux qui changent exprès une page servie) refont LEURS références, différence relue ligne à ligne.
//
// Ce module n'écrit JAMAIS par-dessus un fichier existant (`vitest -u` n'y peut rien). Une référence
// ABSENTE fait échouer le test ; elle ne se crée qu'à la main, avec FIGER_REFERENCES=1. Données inventées.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, vi } from "vitest";

const DOSSIER = join(__dirname, "__instantanes__", "lot-0d");

/** Horloge arrêtée et interrupteurs d'environnement vidés : le rendu ne dépend ni du jour ni de la machine. */
export function poserDecor(): void {
  vi.unstubAllEnvs();
  for (const cle of Object.keys(process.env))
    if (/^(APPORTEUR|CONTRAT)/.test(cle)) delete process.env[cle];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-12T09:00:00Z"));
}

const compares = new Set<string>();

/**
 * À la fin du fichier de test, exige que CHAQUE référence attendue ait été comparée : un cas retiré ou
 * sauté fait rougir, même si son fichier de référence existe toujours.
 */
export function exigerCompares(
  afterAll: (fin: () => void) => void,
  attendues: readonly string[],
): void {
  afterAll(() => expect([...compares].sort()).toEqual([...attendues].sort()));
}

/** Compare un rendu à sa référence : une balise par ligne, pour que la différence se relise. */
export function figer(nom: string, html: string): void {
  // Seule valeur tirée au hasard à chaque rendu : la clé d'envoi (anti double-clic).
  const stable = html.replace(/(name="cleEnvoi" value=")[^"]*"/g, '$1CLE"');
  const rendu = `${stable.replace(/></g, ">\n<")}\n`;
  const chemin = join(DOSSIER, `${nom}.txt`);
  if (!existsSync(chemin)) {
    if (process.env.FIGER_REFERENCES !== "1") throw new Error(`référence absente : ${nom}.txt`);
    mkdirSync(DOSSIER, { recursive: true });
    writeFileSync(chemin, rendu, { flag: "wx" });
  }
  expect(rendu).toBe(readFileSync(chemin, "utf8"));
  compares.add(nom);
}

export const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
export const JETON = "jeton-valide";
export const PARAMS = () => Promise.resolve({ id: ID, jeton: JETON });

export const DOSSIER_SIGNE = {
  id: ID,
  prenom: "Camille",
  nom: "Fictif",
  email: "camille@exemple.test",
  telephone: "0600000000",
  restreint: false,
  statut: "signe",
  aContratSigne: true,
  ibanSaisi: true,
  ibanMasque: "FR76 •••• 0000",
  regimeTva: "assujetti",
  pieces: [],
  declarations: {},
};
