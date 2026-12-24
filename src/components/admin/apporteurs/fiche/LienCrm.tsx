// Fiche V2-31B — « Voir dans le CRM Pro ». L'adresse vient de `crm-sync/lien-crm.ts` : `null`
// (réglage vide ou apporteur jamais arrivé) ne rend rien.
export function LienCrm({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <a href={href} target="_blank" rel="noopener noreferrer" className="underline">
        Voir dans le CRM Pro (nouvel onglet)
      </a>
    </p>
  );
}
