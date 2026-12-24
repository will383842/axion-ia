import type { SourceOfficielle } from "@/content/sources-locales";

/** Lien vers la source officielle, à poser près du chiffre qu'elle établit. */
export function SourceChiffre({
  source,
  className = "text-fg-muted mt-2 text-xs",
}: {
  source: SourceOfficielle;
  className?: string;
}) {
  return (
    <p className={className}>
      Source :{" "}
      <a href={source.url} rel="noopener" className="underline underline-offset-4">
        {source.libelle}
      </a>
      .
    </p>
  );
}
