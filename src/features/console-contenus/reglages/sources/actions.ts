"use server";
// Enveloppes minces de la page Sources : contrôle préfixe et rôle, actions EXISTANTES, puis
// rafraîchissement. Les refus LEVÉS par ces actions sont rendus en phrase française.

import {
  addRssSourceToDb,
  getRssSourceByIdFromDb,
  removeRssSourceFromDb,
  toggleRssSourceInDb,
  updateRssSourceInDb,
  type RssSourceInput,
} from "@/server/actions/content-gen/rss-sources";
import { MESSAGES_CHAMPS_RSS, refusDeSaisie } from "@/server/actions/content-gen/_refus-saisie";
import type { ResultatAction } from "@/server/actions/content-gen/_roles";
import { rafraichirReglage, refusAcces } from "./commun";

function texte(form: FormData, nom: string): string {
  return String(form.get(nom) ?? "").trim();
}

function refus(e: unknown): ResultatAction {
  // Deux ajouts au même instant : la contrainte d'unicité répond avant le contrôle de l'action.
  if ((e as { code?: unknown }).code === "P2002") {
    return { ok: false, message: "Cette adresse de flux est déjà dans la liste." };
  }
  return { ok: false, message: refusDeSaisie(e, MESSAGES_CHAMPS_RSS) };
}

export async function ajouterSource(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  try {
    await addRssSourceToDb({
      name: texte(form, "name"),
      url: texte(form, "url"),
      enabled: true,
      tags: [],
      pollIntervalMin: 60,
      autoPublish: false,
      language: "fr",
    });
  } catch (e) {
    return refus(e);
  }
  rafraichirReglage("sources");
  return { ok: true, message: "Source ajoutée." };
}

/** Seuls le nom et l'adresse changent : le reste est relu en base, jamais pris du formulaire. */
export async function modifierSource(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  const id = texte(form, "id");
  try {
    const s = await getRssSourceByIdFromDb(id);
    if (!s) return refus(new Error("source_not_found"));
    await updateRssSourceInDb(id, {
      name: texte(form, "name"),
      url: texte(form, "url"),
      enabled: s.enabled,
      verticale: s.verticale as RssSourceInput["verticale"],
      tags: [...s.tags],
      pollIntervalMin: s.pollIntervalMin,
      autoPublish: s.autoPublish,
      language: s.language,
    });
  } catch (e) {
    return refus(e);
  }
  rafraichirReglage("sources");
  return { ok: true, message: "Source enregistrée." };
}

/** ÉTEINT la publication automatique d'une source. Aucune action ne sait l'allumer. */
export async function eteindrePublicationAuto(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  const id = texte(form, "id");
  try {
    const s = await getRssSourceByIdFromDb(id);
    if (!s) return refus(new Error("source_not_found"));
    await updateRssSourceInDb(id, {
      name: s.name,
      url: s.url,
      enabled: s.enabled,
      verticale: s.verticale as RssSourceInput["verticale"],
      tags: [...s.tags],
      pollIntervalMin: s.pollIntervalMin,
      autoPublish: false,
      language: s.language,
    });
  } catch (e) {
    return refus(e);
  }
  rafraichirReglage("sources");
  return { ok: true, message: "Publication automatique éteinte." };
}

export async function basculerSource(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  try {
    await toggleRssSourceInDb(texte(form, "id"), texte(form, "enabled") === "true");
  } catch (e) {
    return refus(e);
  }
  rafraichirReglage("sources");
  return { ok: true };
}

export async function retirerSource(
  _etat: ResultatAction | null,
  form: FormData,
): Promise<ResultatAction> {
  const interdit = await refusAcces();
  if (interdit) return interdit;
  try {
    const r = await removeRssSourceFromDb(texte(form, "id"));
    if (!r.ok) return r;
  } catch (e) {
    return refus(e);
  }
  rafraichirReglage("sources");
  return { ok: true };
}
