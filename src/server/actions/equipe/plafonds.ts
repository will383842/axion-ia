"use server";

// Règle les deux plafonds de dépense de l'amélioration des textes. Ce n'est PAS un bouton
// d'allumage : il règle des montants. Super administrateur seulement.

import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { ecrirePlafonds } from "@/server/equipe/textes/plafonds";

async function exigerSuperAdmin(): Promise<{ userId: string } | null> {
  const session = await auth();
  const user = session?.user as { id?: string; email?: string | null; role?: string } | undefined;
  if (!user?.id || !user.email || user.role !== "super_admin") return null;
  return { userId: user.id };
}

function nombre(v: FormDataEntryValue | null): number {
  return Number(String(v ?? "").replace(",", "."));
}

export async function enregistrerPlafondsAction(fd: FormData): Promise<void> {
  const brut = String(fd.get("retour") ?? "");
  // Chemin relatif de la console seulement (jamais une adresse extérieure).
  const retour = brut.startsWith("/") && !brut.startsWith("//") ? brut.split("?")[0]! : "/";
  const admin = await exigerSuperAdmin();
  if (!admin) redirect(`${retour}?plafonds=refus`);
  try {
    await ecrirePlafonds(nombre(fd.get("pageMoisUsd")), nombre(fd.get("moisUsd")), admin.userId);
  } catch {
    redirect(`${retour}?plafonds=refus`);
  }
  redirect(`${retour}?plafonds=ok`);
}
