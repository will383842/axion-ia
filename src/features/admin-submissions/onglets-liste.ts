// Les onglets d'une liste de messages (Actifs / Archivés / Corbeille).
//
// Module PUR : la liste le lit, le test aussi.
//
// 2026-12-07 — la liste « Candidats apporteurs » (En cours / Archivés / Tous /
// Corbeille, puis ses onglets d'étape) a son propre écran, avec ses propres
// onglets : `contacts/commercial/_liste/`. Il ne reste ici que les trois
// onglets des autres listes.

export type OngletListe = "active" | "archived" | "trash";

export interface OngletsListe {
  readonly options: ReadonlyArray<{ value: OngletListe; label: string; href: string }>;
  readonly current: OngletListe;
}

export function ongletsListe(input: {
  readonly base: string;
  readonly searchParams: Record<string, string | undefined>;
}): OngletsListe {
  const { base, searchParams } = input;
  const deleted = searchParams["deleted"] === "true";
  const includeArchived = searchParams["includeArchived"] === "true";
  const archivesSeules = includeArchived && searchParams["status"] === "archived";

  const current: OngletListe = deleted ? "trash" : archivesSeules ? "archived" : "active";
  const lien = (params: string): string => (params ? `${base}?${params}` : base);

  return {
    options: [
      { value: "active", label: "Actifs", href: lien("") },
      { value: "archived", label: "Archivés", href: lien("includeArchived=true&status=archived") },
      { value: "trash", label: "Corbeille", href: lien("deleted=true") },
    ],
    current,
  };
}
