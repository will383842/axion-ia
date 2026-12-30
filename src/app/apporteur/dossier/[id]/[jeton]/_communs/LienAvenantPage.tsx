/** « Un avenant vous attend » : le seul chemin vers l'avenant de la page web. */
export function LienAvenantPage({ base }: { base: string }) {
  return (
    <a
      href={`${base}/avenant-page`}
      className="bg-sand border-border mt-5 block rounded-2xl border p-4 text-[17px] font-bold underline"
    >
      Un avenant vous attend
    </a>
  );
}
