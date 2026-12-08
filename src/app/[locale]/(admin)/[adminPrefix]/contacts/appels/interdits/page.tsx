// Console — « Adresses interdites » (réservations d'appel).
//
// Une adresse interdite ne peut plus réserver, tous types de rendez-vous confondus ; seules les
// réservations faites APRÈS l'interdiction sont annulées. Une interdiction se lève, jamais ne
// s'efface. La garde passe AVANT toute lecture.

import { AdminPageHeader, AdminFilterTabs, AdminEmptyState } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeLectureAppels, peutInterdireReservation } from "@/features/admin-calendly/acces";
import { listerInterdictionsAction } from "@/features/admin-calendly/interdictions-actions";
import type { VueInterdictions } from "@/features/admin-calendly/interdictions-format";
import { FormulaireInterdireAdresse } from "@/components/admin/contacts/FormulaireInterdireAdresse";
import { TableauInterdictions } from "@/components/admin/contacts/TableauInterdictions";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
  searchParams: Promise<{ vue?: string }>;
}

export default async function InterditsPage({
  params,
  searchParams,
}: PageProps): Promise<React.ReactElement> {
  const { locale, adminPrefix } = await params;
  const acces = await gardeLectureAppels(`/${locale}/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/${locale}/${adminPrefix}`} />;
  }
  const { vue: vueBrute } = await searchParams;
  const vue: VueInterdictions = vueBrute === "levees" ? "levees" : "actives";
  const session = await auth();
  const peutEcrire = peutInterdireReservation(
    (session?.user as { role?: string } | undefined)?.role,
  );

  const base = `/${locale}/${adminPrefix}/contacts/appels/interdits`;
  const liste = await listerInterdictionsAction(vue);

  return (
    <>
      <AdminPageHeader
        title="Adresses interdites"
        description="Une adresse interdite ne peut plus réserver d'appel. La personne n'est pas prévenue."
      />
      {!liste.ok ? (
        <AdminEmptyState title="Liste indisponible" description={liste.error} />
      ) : (
        <>
          <AdminFilterTabs
            current={vue}
            options={[
              { value: "actives", label: "Actives", href: base, count: liste.actives },
              {
                value: "levees",
                label: "Levées",
                href: `${base}?vue=levees`,
                count: liste.levees,
              },
            ]}
          />
          <div className="mt-[var(--space-admin-4)]">
            {liste.lignes.length === 0 ? (
              <AdminEmptyState
                title={vue === "actives" ? "Aucune adresse interdite" : "Aucune interdiction levée"}
                description="Rien à afficher pour le moment."
              />
            ) : (
              <TableauInterdictions lignes={liste.lignes} peutEcrire={peutEcrire} vue={vue} />
            )}
          </div>
          {peutEcrire ? (
            <div className="mt-[var(--space-admin-4)]">
              <FormulaireInterdireAdresse />
            </div>
          ) : null}
        </>
      )}
    </>
  );
}
