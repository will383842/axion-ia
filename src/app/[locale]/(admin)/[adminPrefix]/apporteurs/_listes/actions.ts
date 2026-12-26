"use server";

/**
 * Console V10, liste des apporteurs : enregistrer ou retirer une vue. Rien n'est écrit en base :
 * seul le cookie du navigateur de la personne connectée change.
 */

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/auth";
import {
  peutOuvrirDossierApporteur,
  peutOuvrirRubriqueApporteurs,
  type RoleAdmin,
} from "@/server/auth/habilitations";
import { consoleV10Active } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-v10";

import { COOKIE_VUES, NOM_DE_VUE_MAX, VUES_MAX, lireVues, requeteDeVue } from "./vues";

const champ = (fd: FormData, nom: string, max: number): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};

async function modifierLesVues(
  fd: FormData,
  modifier: (role: RoleAdmin) => Parameters<typeof ecrire>[1] | null,
): Promise<void> {
  const prefixe = champ(fd, "adminPrefix", 100);
  if (!/^[A-Za-z0-9_-]+$/.test(prefixe)) return;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${prefixe}/login`);
  const role = ((session.user as { role?: string | null }).role ?? null) as RoleAdmin | null;
  if (!consoleV10Active() || role === null || !peutOuvrirRubriqueApporteurs(role)) return;
  const base = `/fr/${prefixe}/apporteurs`;
  const change = modifier(role);
  if (change) await ecrire(base, change);
  const retour = requeteDeVue(champ(fd, "requete", 600), !peutOuvrirDossierApporteur(role));
  const onglet = champ(fd, "onglet", 20);
  const adresse = new URLSearchParams(retour);
  if (/^[a-z_]+$/.test(onglet)) adresse.set("onglet", onglet);
  redirect(adresse.size > 0 ? `${base}?${adresse.toString()}` : base);
}

async function ecrire(
  chemin: string,
  change: (vues: ReturnType<typeof lireVues>) => ReturnType<typeof lireVues>,
): Promise<void> {
  const boite = await cookies();
  let vues = change(lireVues(boite.get(COOKIE_VUES)?.value));
  // Au-delà de 4 096 octets, le navigateur refuse le cookie sans rien dire.
  while (vues.length > 1 && encodeURIComponent(JSON.stringify(vues)).length > 3800)
    vues = vues.slice(1);
  boite.set(COOKIE_VUES, JSON.stringify(vues), {
    path: chemin,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function enregistrerVueListe(fd: FormData): Promise<void> {
  await modifierLesVues(fd, (role) => {
    const nom = champ(fd, "nom", NOM_DE_VUE_MAX);
    if (!nom) return null;
    const requete = requeteDeVue(champ(fd, "requete", 600), !peutOuvrirDossierApporteur(role));
    // Même nom : la vue est remplacée. Au-delà de la limite, la plus ancienne sort.
    return (vues) => [...vues.filter((v) => v.nom !== nom), { nom, requete }].slice(-VUES_MAX);
  });
}

export async function retirerVueListe(fd: FormData): Promise<void> {
  await modifierLesVues(fd, () => {
    const nom = champ(fd, "nom", NOM_DE_VUE_MAX);
    return (vues) => vues.filter((v) => v.nom !== nom);
  });
}
