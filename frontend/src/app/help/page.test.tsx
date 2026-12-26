import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import HelpPage from "./page";

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

afterEach(() => {
  cleanup();
});

describe("HelpPage", () => {
  it("renders the Help Center and all FAQ categories", () => {
    render(<HelpPage />);

    expect(
      screen.getByRole("heading", { name: "How can we help you?" }),
    ).toBeInTheDocument();

    expect(screen.getByRole("button", { name: "All topics" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    for (const category of [
      "Orders",
      "Inventory",
      "Payments",
      "Organization",
      "Account",
    ]) {
      expect(
        screen.getByRole("button", { name: category }),
      ).toBeInTheDocument();
    }

    expect(screen.getByText("11 answers found")).toBeInTheDocument();
  });

  it("filters FAQs by search text, including keywords", () => {
    render(<HelpPage />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Search help articles" }), {
      target: { value: "razorpay" },
    });

    expect(
      screen.getByText("How are payments created and processed?"),
    ).toBeInTheDocument();
    expect(screen.getByText("1 answer found")).toBeInTheDocument();
    expect(
      screen.queryByText("How do I create and manage orders?"),
    ).not.toBeInTheDocument();
  });

  it("filters FAQs by category", () => {
    render(<HelpPage />);

    fireEvent.click(screen.getByRole("button", { name: "Inventory" }));

    expect(screen.getByText("2 answers found")).toBeInTheDocument();
    expect(
      screen.getByText("How do I adjust inventory stock?"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("What is the relationship between products and inventory?"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("How do I create and manage orders?"),
    ).not.toBeInTheDocument();
  });

  it("combines category and search filters", () => {
    render(<HelpPage />);

    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search help articles" }), {
      target: { value: "refund" },
    });

    expect(screen.getByText("1 answer found")).toBeInTheDocument();
    expect(screen.getByText("How do I request a refund?")).toBeInTheDocument();
    expect(
      screen.queryByText("How are payments created and processed?"),
    ).not.toBeInTheDocument();
  });

  it("shows an empty state and clears search and category filters", () => {
    render(<HelpPage />);

    fireEvent.click(screen.getByRole("button", { name: "Orders" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search help articles" }), {
      target: { value: "nonexistent topic" },
    });

    expect(
      screen.getByRole("heading", { name: "No matching help articles" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(screen.getByRole("searchbox", { name: "Search help articles" })).toHaveValue(
      "",
    );
    expect(screen.getByRole("button", { name: "All topics" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText("11 answers found")).toBeInTheDocument();
  });

  it("expands FAQ answers and links to Support", () => {
    render(<HelpPage />);

    const question = screen.getByText("How do I request a refund?");
    const details = question.closest("details");

    expect(details).not.toBeNull();
    expect(details).not.toHaveAttribute("open");

    fireEvent.click(within(details as HTMLElement).getByText(
      "How do I request a refund?",
    ));

    expect(details).toHaveAttribute("open");
    expect(
      screen.getByRole("link", { name: "Contact support" }),
    ).toHaveAttribute("href", "/support");
  });
});
