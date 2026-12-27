import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

import { apiRequest } from "@/lib/api";
import { GlobalSearch } from "./global-search";

const { mockPush } = vi.hoisted(() => ({
  mockPush: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  apiRequest: vi.fn(),
}));

const mockApiRequest = vi.mocked(apiRequest);

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  }

  return Wrapper;
}

function setupSearch({
  open = true,
  organizationId = "org-123",
  onClose = vi.fn(),
}: {
  open?: boolean;
  organizationId?: string;
  onClose?: () => void;
} = {}) {
  const Wrapper = createWrapper();

  const result = render(
    <Wrapper>
      <GlobalSearch
        open={open}
        organizationId={organizationId}
        onClose={onClose}
      />
    </Wrapper>,
  );

  return { ...result, onClose };
}

beforeEach(() => {
  vi.clearAllMocks();

  mockApiRequest.mockImplementation(async (path) => {
    if (path.includes("/products")) {
      return {
        items: [
          {
            id: "product-1",
            name: "Widget Pro",
            sku: "SKU-001",
            status: "ACTIVE",
          },
        ],
      } as never;
    }

    if (path.includes("/customers")) {
      return {
        items: [
          {
            id: "customer-1",
            firstName: "Aarav",
            lastName: "Sharma",
            email: "aarav@example.com",
            company: null,
          },
        ],
      } as never;
    }

    if (path.includes("/orders")) {
      return {
        items: [
          {
            id: "order-1",
            orderNumber: "ORD-1001",
            status: "CONFIRMED",
          },
        ],
      } as never;
    }

    if (path.includes("/inventory")) {
      return {
        items: [
          {
            id: "inventory-1",
            name: "Widget Stock",
            sku: "INV-001",
            stockStatus: "IN_STOCK",
          },
        ],
      } as never;
    }

    return { items: [] } as never;
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("GlobalSearch", () => {
  it("does not render when closed", () => {
    setupSearch({ open: false });

    expect(
      screen.queryByRole("dialog", { name: "Search your organization" }),
    ).not.toBeInTheDocument();
  });

  it("focuses the search input when opened", () => {
    setupSearch();

    expect(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
    ).toHaveFocus();
    expect(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
    ).toHaveClass(
      "focus-visible:!outline-2",
      "focus-visible:!outline-solid",
      "focus-visible:!outline-[#7955C8]",
      "focus-visible:!outline-offset-2",
    );
  });

  it("shows the minimum search length guidance without making API requests", () => {
    setupSearch();

    expect(
      screen.getByText(
        "Enter at least two characters to find matching records.",
      ),
    ).toBeInTheDocument();

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "a" } },
    );

    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("does not search without an organization ID", async () => {
    setupSearch({ organizationId: "" });

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "widget" } },
    );

    await new Promise((resolve) => window.setTimeout(resolve, 350));

    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("searches all four categories after the debounce and displays results", async () => {
    setupSearch();

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "widget" } },
    );

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledTimes(4);
    });

    expect(await screen.findByText("Widget Pro")).toBeInTheDocument();
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();
    expect(screen.getByText("ORD-1001")).toBeInTheDocument();
    expect(screen.getByText("Widget Stock")).toBeInTheDocument();

    expect(screen.getByText("Products")).toBeInTheDocument();
    expect(screen.getByText("Customers")).toBeInTheDocument();
    expect(screen.getByText("Orders")).toBeInTheDocument();
    expect(screen.getByText("Inventory")).toBeInTheDocument();

    expect(screen.getByText("4 results")).toBeInTheDocument();

    for (const call of mockApiRequest.mock.calls) {
      expect(call[1]).toEqual(
        expect.objectContaining({
          organizationId: "org-123",
        }),
      );
    }
  });

  it("navigates to the matching page and closes after selecting a result", async () => {
    const onClose = vi.fn();
    setupSearch({ onClose });

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "widget" } },
    );

    const productResult = await screen.findByRole("button", {
      name: /Widget Pro/,
    });

    fireEvent.click(productResult);

    expect(mockPush).toHaveBeenCalledWith("/products?search=widget");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("selects the first result with ArrowDown and navigates with Enter", async () => {
    const onClose = vi.fn();
    setupSearch({ onClose });

    const input = screen.getByRole("textbox", {
      name: "Search across your organization",
    });

    fireEvent.change(input, { target: { value: "widget" } });

    const productResult = await screen.findByRole("button", {
      name: /Widget Pro/,
    });

    fireEvent.keyDown(input, { key: "ArrowDown" });

    expect(productResult).toHaveAttribute("aria-current", "true");

    fireEvent.keyDown(input, { key: "Enter" });

    expect(mockPush).toHaveBeenCalledWith("/products?search=widget");
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("wraps selection to the last result when ArrowUp is pressed first", async () => {
    setupSearch();

    const input = screen.getByRole("textbox", {
      name: "Search across your organization",
    });

    fireEvent.change(input, { target: { value: "widget" } });

    const inventoryResult = await screen.findByRole("button", {
      name: /Widget Stock/,
    });

    fireEvent.keyDown(input, { key: "ArrowUp" });

    expect(inventoryResult).toHaveAttribute("aria-current", "true");
  });

  it("wraps selection to the first result after the last result", async () => {
    setupSearch();

    const input = screen.getByRole("textbox", {
      name: "Search across your organization",
    });

    fireEvent.change(input, { target: { value: "widget" } });

    const productResult = await screen.findByRole("button", {
      name: /Widget Pro/,
    });

    await screen.findByRole("button", { name: /Widget Stock/ });

    for (let index = 0; index < 5; index += 1) {
      fireEvent.keyDown(input, { key: "ArrowDown" });
    }

    expect(productResult).toHaveAttribute("aria-current", "true");
  });

  it("closes when Escape is pressed", () => {
    const onClose = vi.fn();
    setupSearch({ onClose });

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("closes when the backdrop is clicked", () => {
    const onClose = vi.fn();
    const { container } = setupSearch({ onClose });

    fireEvent.mouseDown(container.firstChild as HTMLElement);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("shows the no-results message when searches return empty results", async () => {
    mockApiRequest.mockResolvedValue({ items: [] } as never);

    setupSearch();

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "missing" } },
    );

    expect(await screen.findByText("No results found")).toBeInTheDocument();
    expect(screen.getByText(/No matches for "missing"/)).toBeInTheDocument();
  });

  it("shows a partial-results warning when one category fails", async () => {
    mockApiRequest.mockImplementation(async (path) => {
      if (path.includes("/inventory")) {
        throw new Error("Inventory request failed");
      }

      return { items: [] } as never;
    });

    setupSearch();

    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Search across your organization",
      }),
      { target: { value: "widget" } },
    );

    expect(
      await screen.findByText(
        "Some search results could not be loaded. Available results are shown below.",
      ),
    ).toBeInTheDocument();
  });
});
