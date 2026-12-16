// « Publier aussi sur Google » (C5) — proposé APRÈS le dépôt, à tous les clients, sans condition
// de note et sans contrepartie. Lien vide = pas de bouton. `noreferrer` : l'adresse de la page
// (qui peut porter un jeton) ne part pas vers Google.

export function BoutonGoogleAvis({ lien }: { lien: string | null | undefined }) {
  if (!lien) return null;
  return (
    <div className="mt-6 space-y-2">
      <p className="text-fg-soft text-sm">
        Si vous le souhaitez, vous pouvez aussi partager votre avis sur Google. C&apos;est
        facultatif.
      </p>
      <a
        href={lien}
        target="_blank"
        rel="noreferrer noopener"
        className="border-terracotta text-terracotta-deep hover:bg-terracotta-soft inline-flex h-11 items-center rounded-full border-2 px-6 text-sm font-semibold"
      >
        Publier aussi sur Google
      </a>
    </div>
  );
}
