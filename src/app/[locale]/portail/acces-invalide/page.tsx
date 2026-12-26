/**
 * Portail stagiaire — Page accès invalide.
 *
 * URL : /{locale}/portail/acces-invalide
 * Accès : public (cible de redirection depuis /portail/acces/[token] si token KO).
 *
 * Server Component sobre, FR, noindex.
 * Aucun token admin, aucun identifiant technique affiché.
 */

import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";

import { pageNouvelle } from "@/lib/refonte/choix";

export const metadata: Metadata = {
  title: "Lien invalide",
  robots: { index: false, follow: false },
};

export default async function AccesInvalidePage() {
  // Refonte 2027 : clé « portail » (éteinte = page actuelle, inchangée).
  if (await pageNouvelle("portail", "fr")) {
    const { AccesInvalide2027 } = await import("../_v2027/Ecrans");
    return <AccesInvalide2027 />;
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="max-w-md text-center">
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-6 py-6">
          <h1 className="text-sm font-semibold text-amber-800">Lien invalide ou expiré</h1>
          <p className="mt-2 text-sm text-amber-700">
            Ce lien n&apos;est plus valide (il expire au bout de 90 jours). Demandez-en un nouveau
            ci-dessous, ou contactez l&apos;organisme de formation.
          </p>
        </div>
        <Link
          href={"/portail/demander-acces" as never}
          className="inline-block rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-gray-800"
        >
          Recevoir un nouveau lien d&apos;accès
        </Link>
      </div>
    </div>
  );
}
