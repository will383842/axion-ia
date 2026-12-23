import { DATE_MAJ_IMPLANTATIONS } from "@/content/villes/journee-ia-locale";
import { FOUNDER } from "@/lib/brand";

const DATE_LISIBLE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(`${DATE_MAJ_IMPLANTATIONS}T00:00:00Z`));

/** Auteur et date de la dernière révision, visibles sur les pages locales. */
export function SignaturePageLocale({
  className = "text-fg-muted py-6 text-center text-sm",
}: {
  className?: string;
}) {
  return (
    <p className={className}>
      Publié par Axion-IA.com, entreprise dirigée par {FOUNDER.fullName}. Dernière révision le{" "}
      <time dateTime={DATE_MAJ_IMPLANTATIONS}>{DATE_LISIBLE}</time>.
    </p>
  );
}
