/**
 * Banc d'essai du moteur générique (PR 1a) : charge la page fabriquée dans jsdom, avec un faux
 * `fetch` qui garde tout ce que la page envoie. Aucun réseau, aucune base.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { JSDOM } from "jsdom";

import { fabriquerHtml } from "../definition/fabriquer-html";
import { pagePourClient } from "../html";

export const ENDPOINT = "/api/questionnaire-preaudit/00000000-0000-4000-8000-000000000001/JETON";
export const CODE_DIRIGEANT = "abcdef0123456789abcdef01";

export function lireFixture(): Record<string, unknown> {
  const chemin = fileURLToPath(new URL("../__fixtures__/cpts-exemple.json", import.meta.url));
  return JSON.parse(readFileSync(chemin, "utf8")) as Record<string, unknown>;
}

export interface Appel {
  readonly url: string;
  readonly methode: string;
  readonly corps: Record<string, unknown> | null;
}

export interface Banc {
  readonly doc: Document;
  readonly appels: Appel[];
  readonly dom: JSDOM;
}

export interface OptionsBanc {
  readonly definition?: unknown;
  /** Ex. `?m=abc…` ou `?m=abc…&p=c`. */
  readonly recherche?: string;
  /** Réponse du GET brouillon. */
  readonly brouillon?: Record<string, unknown>;
  /** Réponse du POST `/equipe`. */
  readonly reponseEquipe?: Record<string, unknown>;
}

const attendre = () => new Promise<void>((r) => setTimeout(r, 0));
export async function laisserPasser(): Promise<void> {
  for (let i = 0; i < 4; i++) await attendre();
}

export async function monter(o: OptionsBanc = {}): Promise<Banc> {
  const r = fabriquerHtml(o.definition ?? lireFixture());
  if (!r.ok) throw new Error(r.erreurs.join(" | "));
  const page = pagePourClient(r.html, {
    endpoint: ENDPOINT,
    client: "",
    contact: "",
    conservation: "",
    essai: false,
  });
  const appels: Appel[] = [];
  const fauxFetch = (url: string, init?: { method?: string; body?: string }) => {
    const methode = init?.method ?? "GET";
    let corps: Record<string, unknown> | null = null;
    if (typeof init?.body === "string") corps = JSON.parse(init.body) as Record<string, unknown>;
    appels.push({ url, methode, corps });
    let json: Record<string, unknown> = { ok: true };
    if (methode === "GET") json = o.brouillon ?? { ok: true, recu: false, brouillon: null };
    else if (url.includes("/equipe")) json = o.reponseEquipe ?? { ok: true, equipe: [] };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(json) });
  };
  const dom = new JSDOM(page, {
    runScripts: "dangerously",
    url: `https://axion.test/questionnaire/preaudit/ID/JETON${o.recherche ?? ""}`,
    pretendToBeVisual: true,
    beforeParse(w) {
      (w as unknown as { fetch: unknown }).fetch = fauxFetch;
      (w as unknown as { scrollTo: unknown }).scrollTo = () => undefined;
    },
  });
  await laisserPasser();
  return { doc: dom.window.document, appels, dom };
}

// ── Gestes ──────────────────────────────────────────────────────────────────

export function bouton(b: Banc, act: string): HTMLButtonElement {
  const e = b.doc.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
  if (e === null) throw new Error(`bouton introuvable : ${act}`);
  return e;
}
export async function cliquer(b: Banc, act: string): Promise<void> {
  bouton(b, act).click();
  await laisserPasser();
}
export function ecrire(b: Banc, id: string, valeur: string): void {
  const e = b.doc.getElementById(id) as HTMLInputElement | HTMLTextAreaElement | null;
  if (e === null) throw new Error(`champ introuvable : ${id}`);
  e.value = valeur;
  e.dispatchEvent(new b.dom.window.Event("input", { bubbles: true }));
}
export function entrees(b: Banc, nom: string): HTMLInputElement[] {
  return Array.from(b.doc.querySelectorAll<HTMLInputElement>(`input[name="${nom}"]`));
}
/** Coche ou choisit la case de ce nom et de cette valeur (déclenche `change`). */
export function choisir(b: Banc, nom: string, valeur: string, coche = true): HTMLInputElement {
  const e = entrees(b, nom).find((x) => x.value === valeur);
  if (e === undefined) throw new Error(`choix introuvable : ${nom} = ${valeur}`);
  e.checked = coche;
  e.dispatchEvent(new b.dom.window.Event("change", { bubbles: true }));
  return e;
}
export function titre(b: Banc): string {
  return b.doc.querySelector("h1, h2")?.textContent ?? "";
}
export function texteDePage(b: Banc): string {
  return b.doc.body.textContent ?? "";
}
export function erreurs(b: Banc): string[] {
  return Array.from(b.doc.querySelectorAll("[data-erreurs] li")).map((l) => l.textContent ?? "");
}
export function questionsAffichees(b: Banc): string[] {
  return Array.from(b.doc.querySelectorAll("fieldset[data-q]")).map(
    (f) => f.getAttribute("data-q") ?? "",
  );
}
export function dernierEnvoi(b: Banc): Record<string, unknown> {
  const envois = b.appels.filter((a) => a.methode === "POST" && a.url === ENDPOINT);
  const dernier = envois[envois.length - 1];
  if (dernier?.corps == null) throw new Error("aucun envoi");
  return dernier.corps;
}
export function nbEnvois(b: Banc): number {
  return b.appels.filter((a) => a.methode === "POST" && a.url === ENDPOINT).length;
}

// ── Parcours ────────────────────────────────────────────────────────────────

export async function accueil(b: Banc): Promise<void> {
  const c = b.doc.getElementById("consent-traitement") as HTMLInputElement;
  c.checked = true;
  c.dispatchEvent(new b.dom.window.Event("change", { bubbles: true }));
  await cliquer(b, "commencer");
}
export async function identite(b: Banc, email = "dirigeante@exemple.test"): Promise<void> {
  ecrire(b, "ident-prenom", "Alix");
  ecrire(b, "ident-nom", "Durand");
  ecrire(b, "ident-role", "Présidente");
  ecrire(b, "ident-email", email);
  await cliquer(b, "suivant");
}
/** Du lien dirigeant jusqu'à l'écran équipe (partie A remplie). */
export async function jusquALEquipe(b: Banc, email = "dirigeante@exemple.test"): Promise<void> {
  await accueil(b);
  choisir(b, "decideur", "oui");
  await laisserPasser();
  await cliquer(b, "suivant");
  await identite(b, email);
  choisir(b, "q_type_structure", "Association");
  await cliquer(b, "suivant");
  choisir(b, "q_nb_adherents", "20 à 50");
  await cliquer(b, "suivant");
  choisir(b, "q_outils_actuels", "Messagerie e-mail");
  await cliquer(b, "suivant");
  await cliquer(b, "suivant"); // réunions (facultative)
}
/** De l'écran équipe (déjà validé) jusqu'au récapitulatif, partie B remplie. */
export async function partieB(b: Banc): Promise<void> {
  choisir(b, "q_objectifs", "Mieux partager l'information entre les membres");
  choisir(b, "q_objectifs", "Suivre l'avancement des actions");
  await cliquer(b, "suivant");
  choisir(b, "q_objectif_urgent", "Suivre l'avancement des actions");
  await cliquer(b, "suivant");
  const lignes = Array.from(b.doc.querySelectorAll("fieldset[data-ligne]"));
  lignes.forEach((_l, i) => choisir(b, `q_priorites_${i}`, "Haute"));
  await cliquer(b, "suivant");
  await cliquer(b, "suivant"); // freins
  await cliquer(b, "suivant"); // échéance
}
export async function ajouterPersonne(
  b: Banc,
  i: number,
  p: { prenom: string; nom: string; email: string },
): Promise<void> {
  await cliquer(b, "ajouter");
  ecrire(b, `eq-prenom-${i}`, p.prenom);
  ecrire(b, `eq-nom-${i}`, p.nom);
  ecrire(b, `eq-email-${i}`, p.email);
}
