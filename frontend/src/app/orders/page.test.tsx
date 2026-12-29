import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { CreateOrderInput, Order } from "@/hooks/use-orders";
import OrdersPage from "./page";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useOrders: vi.fn(),
  useDialogAccessibility: vi.fn(() => null),
  createDialogProps: vi.fn(),
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: mocks.useAuth,
}));

vi.mock("@/hooks/use-orders", () => ({
  useOrders: mocks.useOrders,
}));

vi.mock("@/hooks/use-dialog-accessibility", () => ({
  useDialogAccessibility: mocks.useDialogAccessibility,
}));

vi.mock("@/components/layout/app-shell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => children,
}));

vi.mock("@/components/orders/create-order-dialog", () => ({
  CreateOrderDialog: (props: {
    organizationId: string;
    currencyCode: string;
    onClose: () => void;
    onCreate: (input: CreateOrderInput) => Promise<Order>;
  }) => {
    mocks.createDialogProps(props);

    return (
      <div role="dialog" aria-label="Mock create order dialog">
        <p>Organization: {props.organizationId}</p>
        <p>Currency: {props.currencyCode}</p>
        <button type="button" onClick={props.onClose}>
          Close mocked dialog
        </button>
        <button
          type="button"
          onClick={() =>
            void props
              .onCreate({
                items: [],
                shippingTotal: "0",
              } as CreateOrderInput)
              .catch(() => undefined)
          }
        >
          Submit mocked order
        </button>
      </div>
    );
  },
}));

const orderFixture = {
  id: "order-1",
  organizationId: "org-1",
  orderNumber: "ORD-1001",
  status: "PENDING",
  currencyCode: "INR",
  subtotal: "2000",
  discountTotal: "100",
  taxTotal: "342",
  shippingTotal: "50",
  grandTotal: "2292",
  channel: "ONLINE",
  notes: "Test order notes",
  customer: {
    id: "customer-1",
    firstName: "Asha",
    lastName: "Sharma",
    company: "Acme",
    email: "asha@example.com",
    phone: "9876543210",
  },
  items: [
    {
      id: "item-1",
      productId: "product-1",
      productName: "Wireless Mouse",
      sku: "MOUSE-001",
      quantity: "2",
      unitPrice: "1000",
      discountAmount: "0",
      taxAmount: "242",
      lineTotal: "2242",
    },
  ],
  placedAt: "2026-12-28T10:00:00.000Z",
  createdAt: "2026-12-28T10:00:00.000Z",
  updatedAt: "2026-12-28T10:00:00.000Z",
  _count: {
    items: 1,
    payments: 0,
  },
} as unknown as Order;

const paginationFixture = {
  page: 1,
  limit: 10,
  total: 1,
  totalPages: 1,
  hasNextPage: false,
  hasPreviousPage: false,
};

const successResult = {
  status: "success" as const,
  data: {
    items: [orderFixture],
    pagination: paginationFixture,
  },
  retry: vi.fn(),
  refresh: vi.fn(),
  create: vi.fn(),
  createStatus: "idle",
  createError: null,
  getOrder: vi.fn(),
};

function setRole(role: string) {
  mocks.useAuth.mockReturnValue({
    user: { id: "user-1", name: "Test User" },
    selectedOrganization: {
      id: "org-1",
      name: "Test Organization",
      role,
      currencyCode: "INR",
    },
    refreshSession: vi.fn(),
  });
}

function setOrdersResult(result: unknown = successResult) {
  mocks.useOrders.mockReturnValue(result);
}

function getLatestFilters() {
  const calls = mocks.useOrders.mock.calls;
  return calls[calls.length - 1]?.[1];
}

describe("OrdersPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, "", "/orders");
    setRole("OWNER");
    setOrdersResult();
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState({}, "", "/orders");
  });

  it("renders the order directory and order summary", () => {
    render(<OrdersPage />);

    expect(
      screen.getByRole("heading", { name: "Orders" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Order directory" }),
    ).toBeTruthy();
    expect(screen.getByText("ORD-1001")).toBeTruthy();
    expect(screen.getByText("Asha Sharma")).toBeTruthy();
    expect(screen.getByText("asha@example.com")).toBeTruthy();
    expect(screen.getAllByText("Pending").length).toBeGreaterThan(0);
    expect(screen.getByText(/₹2,292/)).toBeTruthy();
    expect(screen.getByText("1 order found")).toBeTruthy();
  });

  it("passes the selected organization and default filters to the orders hook", () => {
    render(<OrdersPage />);

    expect(mocks.useOrders).toHaveBeenCalledWith("org-1", {
      page: 1,
      limit: 10,
      search: "",
      customerId: "",
      status: "",
      sortBy: "createdAt",
      sortOrder: "desc",
    });
  });

  it.each(["OWNER", "ADMIN", "MANAGER"])(
    "allows %s to create orders",
    (role) => {
      setRole(role);
      render(<OrdersPage />);

      fireEvent.click(screen.getByRole("button", { name: "Add order" }));

      expect(
        screen.getByRole("dialog", { name: "Mock create order dialog" }),
      ).toBeTruthy();
    },
  );

  it.each(["ANALYST", "MEMBER"])(
    "shows read-only access for %s",
    (role) => {
      setRole(role);
      render(<OrdersPage />);

      expect(screen.getByText("Read-only access")).toBeTruthy();
      expect(
        screen.queryByRole("button", { name: "Add order" }),
      ).toBeNull();
    },
  );

  it("passes organization and currency to the create dialog", () => {
    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Add order" }));

    expect(mocks.createDialogProps).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: "org-1",
        currencyCode: "INR",
        onClose: expect.any(Function),
        onCreate: expect.any(Function),
      }),
    );
  });

  it("closes the create dialog when its close callback is invoked", () => {
    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Add order" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Close mocked dialog" }),
    );

    expect(
      screen.queryByRole("dialog", { name: "Mock create order dialog" }),
    ).toBeNull();
  });

  it("closes the create dialog after successful order creation", async () => {
    const createdOrder = {
      ...orderFixture,
      id: "order-2",
      orderNumber: "ORD-1002",
    } as Order;

    const create = vi.fn().mockResolvedValue(createdOrder);
    setOrdersResult({
      ...successResult,
      create,
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Add order" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Submit mocked order" }),
    );

    await waitFor(() => {
      expect(create).toHaveBeenCalledWith({
        items: [],
        shippingTotal: "0",
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Mock create order dialog" }),
      ).toBeNull();
    });
  });

  it("keeps the create dialog open when order creation fails", async () => {
    const create = vi.fn().mockRejectedValue(new Error("Creation failed"));
    setOrdersResult({
      ...successResult,
      create,
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Add order" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Submit mocked order" }),
    );

    await waitFor(() => {
      expect(create).toHaveBeenCalled();
    });

    expect(
      screen.getByRole("dialog", { name: "Mock create order dialog" }),
    ).toBeTruthy();
  });

  it("updates search and resets the page to one", () => {
    render(<OrdersPage />);

    fireEvent.change(
      screen.getByPlaceholderText("Search order number or customer..."),
      { target: { value: "ORD-200" } },
    );

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        search: "ORD-200",
        page: 1,
      }),
    );
  });

  it("applies a status filter and resets the page", () => {
    render(<OrdersPage />);

    fireEvent.change(screen.getByLabelText("Filter by order status"), {
      target: { value: "SHIPPED" },
    });

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        status: "SHIPPED",
        page: 1,
      }),
    );
  });

  it("changes the sort field and resets the page", () => {
    render(<OrdersPage />);

    fireEvent.change(screen.getByLabelText("Sort orders by"), {
      target: { value: "grandTotal" },
    });

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        sortBy: "grandTotal",
        page: 1,
      }),
    );
  });

  it("toggles sort direction", () => {
    render(<OrdersPage />);

    fireEvent.click(
      screen.getByRole("button", { name: "Sort ascending" }),
    );

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        sortOrder: "asc",
        page: 1,
      }),
    );

    expect(
      screen.getByRole("button", { name: "Sort descending" }),
    ).toBeTruthy();
  });

  it("clears search, status, and sorting filters", () => {
    render(<OrdersPage />);

    fireEvent.change(
      screen.getByPlaceholderText("Search order number or customer..."),
      { target: { value: "ORD-200" } },
    );
    fireEvent.change(screen.getByLabelText("Filter by order status"), {
      target: { value: "SHIPPED" },
    });
    fireEvent.change(screen.getByLabelText("Sort orders by"), {
      target: { value: "grandTotal" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        page: 1,
        search: "",
        status: "",
        sortBy: "createdAt",
        sortOrder: "desc",
      }),
    );
  });

  it("changes the rows-per-page setting and resets the page", () => {
    render(<OrdersPage />);

    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "20" },
    });

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        limit: 20,
        page: 1,
      }),
    );
  });

  it("moves to the next page when another page is available", () => {
    setOrdersResult({
      ...successResult,
      data: {
        ...successResult.data,
        pagination: {
          ...paginationFixture,
          total: 25,
          totalPages: 3,
          hasNextPage: true,
        },
      },
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({ page: 2 }),
    );
  });

  it("moves to the previous page when a previous page is available", () => {
    setOrdersResult({
      ...successResult,
      data: {
        ...successResult.data,
        pagination: {
          ...paginationFixture,
          page: 2,
          total: 25,
          totalPages: 3,
          hasPreviousPage: true,
          hasNextPage: true,
        },
      },
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({ page: 1 }),
    );
  });

  it("shows the initial empty state when no orders exist", () => {
    setOrdersResult({
      ...successResult,
      data: {
        items: [],
        pagination: {
          ...paginationFixture,
          total: 0,
          totalPages: 0,
        },
      },
    });

    render(<OrdersPage />);

    expect(screen.getByText("No orders yet")).toBeTruthy();
    expect(
      screen.getByText("Orders created in your organization will appear here."),
    ).toBeTruthy();
  });

  it("shows the filtered empty state and allows clearing filters", () => {
    setOrdersResult({
      ...successResult,
      data: {
        items: [],
        pagination: {
          ...paginationFixture,
          total: 0,
          totalPages: 0,
        },
      },
    });

    render(<OrdersPage />);

    fireEvent.change(
      screen.getByPlaceholderText("Search order number or customer..."),
      { target: { value: "missing-order" } },
    );

    expect(screen.getByText("No matching orders")).toBeTruthy();

    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[1]);

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({ search: "", page: 1 }),
    );
  });

  it("renders the loading state", () => {
    setOrdersResult({
      status: "loading",
      retry: vi.fn(),
    });

    render(<OrdersPage />);

    expect(screen.getByText("Loading orders...")).toBeTruthy();
  });

  it("renders the error state and invokes retry", () => {
    const retry = vi.fn();

    setOrdersResult({
      status: "error",
      error: {
        message: "Unable to reach the server",
      },
      retry,
    });

    render(<OrdersPage />);

    expect(
      screen.getByText("Unable to load orders"),
    ).toBeTruthy();
    expect(screen.getByText("Unable to reach the server")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(retry).toHaveBeenCalledOnce();
  });

  it("opens and renders order details", async () => {
    const getOrder = vi.fn().mockResolvedValue(orderFixture);
    setOrdersResult({
      ...successResult,
      getOrder,
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    expect(getOrder).toHaveBeenCalledWith("order-1");

    const dialog = await screen.findByRole("dialog", {
      name: "ORD-1001",
    });

    expect(dialog).toBeTruthy();
    expect(screen.getByText("Wireless Mouse")).toBeTruthy();
    expect(screen.getByText("SKU: MOUSE-001")).toBeTruthy();
    expect(screen.getByText("9876543210")).toBeTruthy();
    expect(screen.getByText("Test order notes")).toBeTruthy();
    expect(screen.getAllByText("ONLINE").length).toBeGreaterThan(0);
    expect(screen.getByText("Subtotal")).toBeTruthy();
    expect(screen.getByText("Discount")).toBeTruthy();
    expect(screen.getByText("Tax")).toBeTruthy();
    expect(screen.getByText("Shipping")).toBeTruthy();
  });

  it("closes order details using the close button", async () => {
    setOrdersResult({
      ...successResult,
      getOrder: vi.fn().mockResolvedValue(orderFixture),
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    await screen.findByRole("dialog", { name: "ORD-1001" });

    fireEvent.click(
      screen.getByRole("button", { name: "Close order details" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "ORD-1001" }),
      ).toBeNull();
    });
  });

  it("shows an error when order details cannot be retrieved", async () => {
    setOrdersResult({
      ...successResult,
      getOrder: vi.fn().mockRejectedValue(new Error("Order not found")),
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    expect(await screen.findByText("Order not found")).toBeTruthy();
    expect(
      screen.getByRole("dialog", { name: "Order" }),
    ).toBeTruthy();
  });

  it("renders the empty line-items fallback in order details", async () => {
    const orderWithoutItems = {
      ...orderFixture,
      items: [],
    } as unknown as Order;

    setOrdersResult({
      ...successResult,
      getOrder: vi.fn().mockResolvedValue(orderWithoutItems),
    });

    render(<OrdersPage />);

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    expect(
      await screen.findByText("No line items were returned for this order."),
    ).toBeTruthy();
  });

  it("initializes search from the URL query parameter", async () => {
    window.history.replaceState({}, "", "/orders?search=ORD-URL");

    render(<OrdersPage />);

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText("Search order number or customer..."),
      ).toHaveProperty("value", "ORD-URL");
    });

    expect(getLatestFilters()).toEqual(
      expect.objectContaining({
        search: "ORD-URL",
        page: 1,
      }),
    );
  });
});
