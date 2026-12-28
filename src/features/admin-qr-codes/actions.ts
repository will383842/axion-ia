// Server Actions admin /qr-codes — QR codes dynamiques (liens pilotables).
// Calqué sur src/features/admin-job-offers/actions.ts (auth inline, Zod,
// requireAdminWrite, revalidatePath). Aucune indexation (routes /qr = noindex
// implicite, redirections). Décision Will 2026-07-18.

"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { peutAgirSurLesApporteurs } from "@/server/auth/habilitations";
import { QR_CATEGORY_VALUES } from "./categories";
import { type CodeErreurQr } from "./erreurs";

/** Contrôle des droits : rend `false` (jamais d'exception) quand la personne ne peut pas écrire. */
async function peutEcrire(): Promise<boolean> {
  const session = await auth();
  if (!session?.user?.id) return false;
  const role = (session.user as { role?: string }).role;
  return role === "super_admin" || role === "admin" || role === "editor";
}

const LIST_PATH = adminPath("fr", "qr-codes");

/** Renvoie vers la page d'origine avec un code d'erreur (message lisible affiché par la page). */
function retourErreur(chemin: string, code: CodeErreurQr): never {
  redirect(`${chemin}?erreur=${code}`);
}

const idSchema = z.string().uuid();

const upsertSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Slug : minuscules, chiffres et tirets uniquement."),
  destinationUrl: z.string().trim().url("URL de destination invalide.").max(2000),
  label: z.string().trim().min(2).max(200),
  category: z.enum(QR_CATEGORY_VALUES).default("general"),
  active: z.coerce.boolean().default(true),
});

/** Crée un QR dynamique puis redirige vers la liste. */
export async function createQrLinkAction(formData: FormData): Promise<void> {
  const ici = `${LIST_PATH}/new`;
  if (!(await peutEcrire())) retourErreur(ici, "droit");
  const analyse = upsertSchema.safeParse({
    slug: formData.get("slug"),
    destinationUrl: formData.get("destinationUrl"),
    label: formData.get("label"),
    category: formData.get("category"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  });
  if (!analyse.success) retourErreur(ici, "saisie");
  const input = analyse.data;

  const exists = await prisma.qrLink.findUnique({
    where: { slug: input.slug },
    select: { id: true },
  });
  if (exists) retourErreur(ici, "slug-pris");

  await prisma.qrLink.create({ data: input });
  revalidatePath(LIST_PATH);
  redirect(LIST_PATH);
}

/** Met à jour un QR (slug/destination/label/actif) puis redirige vers la liste. */
export async function updateQrLinkAction(formData: FormData): Promise<void> {
  const idLu = idSchema.safeParse(formData.get("id"));
  if (!idLu.success) retourErreur(LIST_PATH, "introuvable");
  const id = idLu.data;
  const ici = `${LIST_PATH}/${id}`;
  if (!(await peutEcrire())) retourErreur(ici, "droit");
  const analyse = upsertSchema.safeParse({
    slug: formData.get("slug"),
    destinationUrl: formData.get("destinationUrl"),
    label: formData.get("label"),
    category: formData.get("category"),
    active: formData.get("active") === "on" || formData.get("active") === "true",
  });
  if (!analyse.success) retourErreur(ici, "saisie");
  const input = analyse.data;

  const clash = await prisma.qrLink.findFirst({
    where: { slug: input.slug, NOT: { id } },
    select: { id: true },
  });
  if (clash) retourErreur(ici, "slug-pris");

  await prisma.qrLink.update({ where: { id }, data: input });
  revalidatePath(LIST_PATH);
  redirect(LIST_PATH);
}

/** Active/désactive un QR (une redirection désactivée renvoie 404). */
export async function toggleQrLinkAction(formData: FormData): Promise<void> {
  const idLu = idSchema.safeParse(formData.get("id"));
  if (!idLu.success) retourErreur(LIST_PATH, "introuvable");
  const id = idLu.data;
  const ici = `${LIST_PATH}/${id}`;
  if (!(await peutEcrire())) retourErreur(ici, "droit");
  const current = await prisma.qrLink.findUnique({ where: { id }, select: { active: true } });
  if (!current) retourErreur(LIST_PATH, "introuvable");
  await prisma.qrLink.update({ where: { id }, data: { active: !current.active } });
  revalidatePath(LIST_PATH);
}

/** Supprime définitivement un QR (le QR imprimé renverra alors 404). */
export async function deleteQrLinkAction(formData: FormData): Promise<void> {
  const idLu = idSchema.safeParse(formData.get("id"));
  if (!idLu.success) retourErreur(LIST_PATH, "introuvable");
  const id = idLu.data;
  if (!(await peutEcrire())) retourErreur(`${LIST_PATH}/${id}`, "droit");
  await prisma.qrLink.delete({ where: { id } });
  revalidatePath(LIST_PATH);
  redirect(LIST_PATH);
}

/** Désactive (ou réactive) le QR d'une carte de visite d'apporteur : le QR imprimé mène alors à l'accueil. */
export async function basculerCarteApporteurAction(formData: FormData): Promise<void> {
  const ici = adminPath("fr", "qr-codes/cartes-apporteurs");
  // La carte d'un apporteur : plus étroit que les autres QR, administrateurs seulement.
  const personne = (await auth())?.user as { role?: string } | undefined;
  if (!peutAgirSurLesApporteurs(personne?.role)) retourErreur(ici, "droit");
  const codeLu = z
    .string()
    .regex(/^[0-9a-hjkmnp-tv-z]{10}$/)
    .safeParse(formData.get("code"));
  if (!codeLu.success) retourErreur(ici, "introuvable");
  const code = codeLu.data;
  const actuel = await prisma.apporteurCarteCode.findUnique({
    where: { code },
    select: { desactiveLe: true },
  });
  if (!actuel) retourErreur(ici, "introuvable");
  await prisma.apporteurCarteCode.update({
    where: { code },
    data: { desactiveLe: actuel.desactiveLe ? null : new Date() },
  });
  revalidatePath(ici);
}
