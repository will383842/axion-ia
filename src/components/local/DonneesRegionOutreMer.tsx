import { DONNEES_OUTRE_MER } from "@/content/regions-outre-mer";

/** Les faits sourcés d'une région d'outre-mer (rien en métropole). */
export function DonneesRegionOutreMer({
  slug,
  classeTexte = "text-fg-soft mt-4 text-base leading-relaxed",
}: {
  slug: string;
  classeTexte?: string;
}) {
  const donnees = DONNEES_OUTRE_MER[slug];
  if (!donnees) return null;
  return (
    <>
      <ul>
        {donnees.faits.map((f) => (
          <li key={f.texte} className={classeTexte}>
            {f.texte}{" "}
            <a href={f.url} rel="noopener" className="underline underline-offset-4">
              Source : {f.libelle}
            </a>
          </li>
        ))}
      </ul>
      <p className={classeTexte}>{donnees.lecture}</p>
    </>
  );
}
