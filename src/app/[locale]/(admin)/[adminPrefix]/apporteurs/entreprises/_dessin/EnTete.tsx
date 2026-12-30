/** Titre d'une page du nouveau dessin, avec son geste à droite. Les onglets sont dans la barre de section. */
export function EnTete({ titre, geste }: { titre: string; geste?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold [overflow-wrap:anywhere]">{titre}</h1>
      {geste}
    </header>
  );
}
