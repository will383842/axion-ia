import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { MessageApresAccord } from "./MessageApresAccord";

describe("MessageApresAccord", () => {
  it("page créée : « en ligne » et lien vers la page", () => {
    const { container } = render(<MessageApresAccord ok="1" slug="lea-lyon" />);
    expect(container.textContent).toContain("Votre page est en ligne");
    expect(container.textContent).not.toContain("dès que possible");
    expect(container.querySelector("a")?.getAttribute("href")).toBe("/fr/equipe/lea-lyon");
  });
  it("accord sans page : « dès que ce sera possible », aucun lien", () => {
    const { container } = render(<MessageApresAccord ok="2" slug={null} />);
    expect(container.textContent).toContain("dès que ce sera possible");
    expect(container.textContent).not.toContain("est en ligne");
    expect(container.querySelector("a")).toBeNull();
  });
  it("ok=1 forgé sans page en ligne : jamais « en ligne »", () => {
    const { container } = render(<MessageApresAccord ok="1" slug={null} />);
    expect(container.textContent).not.toContain("est en ligne");
  });
  it("le lien a le même contour de focus visible que les autres liens", () => {
    const { container } = render(<MessageApresAccord ok="1" slug="lea-lyon" />);
    const classes = container.querySelector("a")!.className;
    expect(classes).toContain("focus-visible:outline-2");
    expect(classes).toContain("focus-visible:outline-offset-2");
    expect(classes).toContain("focus-visible:outline-terracotta");
  });
  it("sans résultat : rien", () => {
    const { container } = render(<MessageApresAccord ok="" slug={null} />);
    expect(container.textContent).toBe("");
  });
});
