import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { AdminNotificationsDropdown } from "../AdminNotificationsDropdown";
import type { AdminNotificationItem } from "../AdminNotificationsDropdown";

afterEach(cleanup);

const item = (severity: AdminNotificationItem["severity"]): AdminNotificationItem => ({
  id: severity,
  title: `titre ${severity}`,
  href: "/x",
  severity,
  createdAt: "2026-12-10T23:30:00Z",
});

describe("pastille de la cloche", () => {
  it("une information seule reste listée, sans pastille rouge", () => {
    const { container } = render(
      <AdminNotificationsDropdown items={[item("info")]} allHref="/a" />,
    );
    expect(container.querySelector("summary")?.getAttribute("aria-label")).toBe("Notifications");
    expect(container.querySelector("summary span")).toBeNull();
    expect(screen.getByText("titre info")).toBeTruthy();
    expect(screen.getByText("11/12/2026 00:30")).toBeTruthy();
  });

  it("la pastille ne compte que ce qui demande attention", () => {
    const { container } = render(
      <AdminNotificationsDropdown items={[item("destructive"), item("info")]} allHref="/a" />,
    );
    expect(container.querySelector("summary span")?.textContent).toBe("1");
  });
});
