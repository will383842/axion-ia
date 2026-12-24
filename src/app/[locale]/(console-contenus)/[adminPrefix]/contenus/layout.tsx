// Console contenus v2 : cadre et garde d'accès (lot L0 de F156).
//
// Groupe de routes à part, `(console-contenus)/[adminPrefix]/contenus` : il coexiste avec
// `(admin)/[adminPrefix]` sans le toucher (preuve : `next build --experimental-build-mode compile`,
// la route sort en `/[locale]/[adminPrefix]/contenus`).
//
// Même doctrine que le layout de la console Axion-IA.com :
//   1. préfixe d'adresse contre l'environnement : 404 silencieux sinon (pas d'empreinte) ;
//   2. console en français seulement ;
//   3. session obligatoire, sinon renvoi vers la page de connexion de la console ;
//   4. rôle reconnu (`peutConsulter`), sinon écran « accès refusé » qui le dit ;
//   5. noindex ; titre fonction de la SESSION seulement, jamais du préfixe (V1-16, oracle).
//
// ⚠️ Le titre ne lit ni `params` ni le préfixe (`titre-console.spec.ts` le vérifie sur le layout
// admin ; `garde.spec.tsx` ici).

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";
import { auth } from "@/auth";
import type { Locale } from "@/i18n/routing";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { prefixeAdminAttendu } from "@/lib/prefixe-admin";
import { ID_BANNIERE_CONSENTEMENT } from "@/lib/analytics/surface-console";
import { metadataConsole } from "@/lib/titre-console";
import { peutConsulter } from "@/server/auth/habilitations";
import { racineConsole } from "@/features/console-contenus/liens";
// H7 L2 : la console charge la feuille complète, en plus de `public.css` du layout `[locale]`.
import "@/app/globals.css";
import "@/app/admin.css"; // jetons de l'écran « accès refusé » (AccesRefuse)
import "@/features/console-contenus/contenus.css";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  let authentifie = false;
  try {
    const session = (await auth()) as { user?: { role?: string | null } | null } | null;
    authentifie = Boolean(session?.user) && peutConsulter(session?.user?.role ?? null);
  } catch {
    authentifie = false;
  }
  return metadataConsole(authentifie);
}

// Masque la coquille publique (en-tête, pied, bandeau de consentement) : même raisonnement que
// `adminHidePublicShellCss` du layout de la console Axion-IA.com, avec `body:has(.cc-app)`.
// Sélecteurs sur des attributs STABLES (`data-chrome`), pas sur des classes de couleur.
const CSS_MASQUE_COQUILLE_PUBLIQUE = `
  body:has(.cc-app) header[data-chrome="entete-public"],
  body:has(.cc-app) footer[data-chrome="pied-public"],
  body:has(.cc-app) aside.bg-sage-soft,
  body:has(.cc-app) #${ID_BANNIERE_CONSENTEMENT} { display: none !important; }
  body:has(.cc-app) #main { display: block; padding: 0; margin: 0; max-width: none; }
`.trim();

interface Props {
  children: React.ReactNode;
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function LayoutConsoleContenus({ children, params }: Props) {
  const { locale, adminPrefix } = await params;
  const attendu = prefixeAdminAttendu();

  // 1. Production sans variable : `null`, tout est refusé.
  if (attendu === null || adminPrefix !== attendu) notFound();

  // 2. Console en français seulement.
  if (locale !== "fr") redirect(racineConsole(attendu));

  setRequestLocale(locale as Locale);

  // 3. Session. (cast inline : voir le commentaire du layout admin sur Turbopack)
  const session = (await auth()) as { user?: { role?: string | null } | null } | null;
  if (!session?.user) redirect(`/fr/${attendu}/login`);

  // 4. Rôle reconnu.
  if (!peutConsulter(session.user.role ?? null)) {
    return (
      <AccesRefuse
        motif={
          "Votre compte n'a pas de rôle reconnu pour la console. " +
          "Demandez à un administrateur de vous en attribuer un."
        }
        retourHref={`/${locale}/${attendu}/login`}
      />
    );
  }

  // 5. Cadre : la grille `.cc-app` reçoit le menu et la zone de contenu rendus par chaque page
  //    (`Cadre`), car seule la page connaît son entrée active. Aucun second élément main.
  return (
    <div className="cc-app">
      <style dangerouslySetInnerHTML={{ __html: CSS_MASQUE_COQUILLE_PUBLIQUE }} />
      {children}
    </div>
  );
}
