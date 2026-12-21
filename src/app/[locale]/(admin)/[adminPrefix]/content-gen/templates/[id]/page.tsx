/**
 * Content Generator — Template edit (§ 12.1).
 */

import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getTemplate } from "@/server/actions/content-gen/templates";
import { listerVersionsTemplate } from "@/server/actions/content-gen/template-versions";
import { TemplatesEditV2 } from "./_v2/TemplatesEditV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string; id: string }>;
}

export default async function EditTemplatePage({ params }: PageProps) {
  const { adminPrefix, id } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  const template = await getTemplate(id);
  if (!template) notFound();

  const role = (session.user as { role?: string }).role;
  const versions = (await listerVersionsTemplate(id)).map((v) => ({
    id: v.id,
    version: v.version,
    dateLisible: v.createdAt.toLocaleString("fr-FR", { timeZone: "Europe/Paris" }),
    auteur: v.changedBy,
    apercu: v.apercuSysteme,
  }));
  return (
    <TemplatesEditV2
      template={template}
      adminPrefix={adminPrefix}
      versions={versions}
      peutRestaurer={role === "admin" || role === "super_admin"}
    />
  );
}
