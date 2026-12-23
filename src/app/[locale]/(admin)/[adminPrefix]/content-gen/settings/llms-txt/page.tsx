/**
 * Console — llms.txt, en lecture seule (04/12/2026).
 *
 * /llms.txt est produit automatiquement par `src/app/_llms/llms-txt-court.ts` à partir du contenu
 * du site. Cet écran n'affiche que ce texte : rien à modifier ici.
 */

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { construireLlmsTxt } from "@/app/_llms/llms-txt-court";
import { LlmsTxtV2 } from "./_v2/LlmsTxtV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function LlmsTxtPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  let content: string | null = null;
  try {
    content = (await construireLlmsTxt()).texte;
  } catch {
    content = null;
  }

  return <LlmsTxtV2 content={content} />;
}
