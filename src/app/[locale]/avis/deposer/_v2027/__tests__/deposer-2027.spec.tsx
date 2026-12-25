/** « Déposer un avis » v2027 : le formulaire actuel est présent ; lien vers le hub seulement s'il existe. */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/components/forms/ReviewSubmissionForm", () => ({
  ReviewSubmissionForm: () => <form data-formulaire-avis />,
}));
vi.mock("@/components/reviews/ReviewQrCta", () => ({ ReviewQrCta: () => <div data-qr /> }));

import { CorpsDeposer2027 } from "../CorpsDeposer";

describe("déposer", () => {
  it("le formulaire actuel est présent, lien vers le hub seulement s'il existe", () => {
    const ouvert = renderToStaticMarkup(<CorpsDeposer2027 hubOuvert />);
    const ferme = renderToStaticMarkup(<CorpsDeposer2027 hubOuvert={false} />);
    expect(ouvert).toContain("data-formulaire-avis");
    expect(ferme).toContain("data-formulaire-avis");
    expect(ouvert).toContain('href="/fr/avis"');
    expect(ferme).not.toContain('href="/fr/avis"');
  });
});
