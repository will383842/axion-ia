// Le retour à l'accueil de l'espace, sous les écrans d'état des pages d'avenant (souvent ouvertes depuis un e-mail).

export function RetourEspace({ id, jeton }: { id: string; jeton: string }) {
  return (
    <a
      href={`/apporteur/dossier/${id}/${jeton}`}
      className="text-terracotta-deep focus-visible:outline-terracotta mt-6 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
    >
      ← Retour à mon espace
    </a>
  );
}
