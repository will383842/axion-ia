// Parcours 35 (lot 0-G2) — PILOTE, NON PILOTE, RETOUR ARRIÈRE, sur un vrai serveur.
//
// Le parcours lance lui-même ses deux serveurs (`next start`, même build, même base de bac à sable) : aucun
// réglage à ajouter dans la CI. Le serveur « témoin » n'a aucun réglage du nouvel espace ; le serveur « pilote »
// ajoute seulement `APPORTEUR_ESPACE_V10_PILOTES=<id d'un dossier fictif>`.
//   35.a le dossier NON pilote rend, sur le serveur pilote, les mêmes pages que sur le témoin (la référence) ;
//        le dossier pilote, lui, change (sinon la comparaison ne prouverait rien) ;
//   35.b après passage sur le nouvel espace, pilote retiré et site relancé, le dossier retrouve ses pages d'avant.
// Limite : les pages sont CONSULTÉES, aucun formulaire n'est envoyé. Données fictives.
// Dossiers sans entreprise, commission, photo ni avenant : écrans vides seulement.
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { sauterSansBacASable } from "./outillage/bac-a-sable";
import { refuserCookies } from "./outillage/aides";
import { allumerInterrupteurs, DELAI_AVEC_VERROU_MS } from "./outillage/aides-demandes";
import { apporteurMonde, type ApporteurMonde } from "./outillage/campagne";

sauterSansBacASable();
test.describe.configure({ mode: "serial", timeout: 600_000 });

const PAGES = [
  "",
  "/entreprises",
  "/demandes",
  "/commissions",
  "/mes-commissions",
  "/stats",
  "/factures",
  "/documents",
  "/aide",
  "/challenge",
  "/ma-page",
  "/outils",
  "/supports",
  "/supports/kit-reseaux",
  "/photo",
  "/photo/recentes",
  "/avenant",
  "/avenant-appel",
  "/avenant-page",
];

const PORT_TEMOIN = 3035;
const PORT_PILOTE = 3036;

interface Serveur {
  base: string;
  arreter: () => Promise<void>;
}

async function lancerServeur(port: number, pilotes: string): Promise<Serveur> {
  if (!existsSync(".next/BUILD_ID"))
    throw new Error("parcours 35 : aucun build (.next/BUILD_ID). Lancez `pnpm build` d'abord.");
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env["APPORTEUR_ESPACE_V10_ENABLED"];
  delete env["APPORTEUR_ESPACE_V10_PILOTES"];
  // Comme en production : menu à 5 entrées, « Mes supports », carte de visite et kit réseaux.
  env["APPORTEUR_SUPPORTS_FICHES_ENABLED"] = "true";
  env["APPORTEUR_CARTE_VISITE_ENABLED"] = "true";
  env["APPORTEUR_KIT_RESEAUX_ENABLED"] = "true";
  if (pilotes !== "") env["APPORTEUR_ESPACE_V10_PILOTES"] = pilotes;
  const base = `http://localhost:${port}`;
  const occupe = await fetch(`${base}/fr`).then(
    () => true,
    () => false,
  );
  if (occupe) throw new Error(`parcours 35 : le port ${port} est déjà pris`);
  const p: ChildProcess = spawn("node_modules/.bin/next", ["start", "-p", String(port)], {
    env,
    stdio: ["ignore", "ignore", "inherit"],
    detached: true,
  });
  const arreter = async (): Promise<void> => {
    if (p.exitCode !== null || p.signalCode !== null) return;
    const fini = new Promise((r) => p.once("exit", r));
    process.kill(-p.pid!, "SIGTERM");
    await fini;
  };
  const limite = Date.now() + 120_000;
  while (
    !(await fetch(`${base}/fr`).then(
      (r) => r.ok,
      () => false,
    ))
  ) {
    if (p.exitCode !== null || Date.now() > limite) {
      await arreter();
      throw new Error(`parcours 35 : le serveur du port ${port} ne répond pas`);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return { base, arreter };
}

/** Ce que la personne reçoit : statut, adresse finale, titre et corps de page sans ce qui change à chaque rendu. */
async function rendu(
  page: Page,
  serveur: Serveur,
  dossier: ApporteurMonde,
  suite: string,
): Promise<string> {
  const lien = dossier.lien.replace(/\/$/, "");
  const reponse = await page.goto(`${serveur.base}${lien}${suite}`, { waitUntil: "networkidle" });
  const corps = await page.evaluate(() => {
    const copie = document.body.cloneNode(true) as HTMLElement;
    for (const e of copie.querySelectorAll(
      "script, style, link, noscript, template, next-route-announcer, div[hidden][id^='S:']",
    ))
      e.remove();
    // Clé d'envoi tirée au hasard à chaque rendu (anti double-clic).
    for (const e of copie.querySelectorAll("input[name='cleEnvoi']"))
      e.setAttribute("value", "CLE");
    // Aperçus d'images : « en préparation » ou « prêt » selon l'instant de la lecture.
    for (const e of copie.querySelectorAll("[data-cadre-apercu]")) {
      e.setAttribute("aria-busy", "ETAT");
      e.setAttribute("data-cadre-apercu", "ETAT");
      e.replaceChildren();
    }
    return copie.innerHTML.replace(/></g, ">\n<");
  });
  const adresse = new URL(page.url()).pathname.replace(lien, "<dossier>");
  return `${reponse!.status()} ${adresse}\n${await page.title()}\n${corps}`;
}

let liberer: (() => Promise<void>) | undefined;
let temoin: Serveur | undefined;
let essai: Serveur | undefined;
let pilote: ApporteurMonde;
let autre: ApporteurMonde;
const avant = new Map<string, string>();

test.beforeAll(async () => {
  test.setTimeout(DELAI_AVEC_VERROU_MS);
  // Les réglages en base sont communs à tous les parcours : sous verrou, avec la page « Demandes » ouverte.
  liberer = await allumerInterrupteurs({ fenetre_rappel: true });
  pilote = apporteurMonde("pilote-35");
  autre = apporteurMonde("non-pilote-35");
  temoin = await lancerServeur(PORT_TEMOIN, "");
  essai = await lancerServeur(PORT_PILOTE, pilote.id);
});

test.afterAll(async () => {
  await essai?.arreter();
  await temoin?.arreter();
  await liberer?.();
});

test("@apporteur parcours 35.a — le dossier non pilote garde les pages actuelles", async ({
  page,
}) => {
  await refuserCookies(page);
  const changees: string[] = [];
  const ouvertes: string[] = [];
  const accueils: string[] = [];
  let accueil = "";
  for (const suite of PAGES) {
    // Une première visite peut écrire (« dernière visite ») : on la fait avant de comparer.
    await rendu(page, temoin!, autre, suite);
    await rendu(page, temoin!, pilote, suite);
    const reference = await rendu(page, temoin!, autre, suite);
    if (reference.startsWith("200 ")) ouvertes.push(suite);
    const adresse = reference.split("\n")[0]!;
    if (suite === "") accueil = adresse;
    else if (adresse === accueil) accueils.push(suite);
    expect
      .soft(await rendu(page, essai!, autre, suite), `non pilote, page « ${suite} »`)
      .toBe(reference);
    const actuelle = await rendu(page, temoin!, pilote, suite);
    avant.set(suite, actuelle);
    const v10 = await rendu(page, essai!, pilote, suite);
    if (v10 !== actuelle) changees.push(suite);
  }
  // Le réglage pilote agit vraiment : au moins l'accueil et les pages principales changent pour le pilote.
  const principales = ["", "/entreprises", "/demandes", "/documents", "/supports"];
  // Fermée pour ce dossier ; « /avenant » répond « aucune mise à jour », et les pages photo, éteintes,
  // ramènent à l'accueil du dossier : elles sont donc comparées aussi.
  const fermees = ["/avenant-appel"];
  for (const suite of ["/photo", "/photo/recentes"])
    expect(accueils, `« ${suite} » éteinte ramène à l'accueil`).toContain(suite);
  expect(ouvertes).toEqual(PAGES.filter((p) => !fermees.includes(p)));
  expect(changees).toEqual(expect.arrayContaining(principales));
});

test("@apporteur parcours 35.b — retiré des pilotes, le dossier retrouve ses pages d'avant", async ({
  page,
}) => {
  expect(avant.size).toBe(PAGES.length);
  await refuserCookies(page);
  await essai!.arreter();
  essai = await lancerServeur(PORT_PILOTE, "");
  for (const suite of PAGES)
    expect
      .soft(await rendu(page, essai, pilote, suite), `retour arrière, page « ${suite} »`)
      .toBe(avant.get(suite));
});
