import { cleanup, render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  ioMock,
  socketOnMock,
  socketOffMock,
  disconnectMock,
  handlers,
  useAuthMock,
} = vi.hoisted(() => ({
  ioMock: vi.fn(),
  socketOnMock: vi.fn(),
  socketOffMock: vi.fn(),
  disconnectMock: vi.fn(),
  handlers: new Map<string, (...args: unknown[]) => void>(),
  useAuthMock: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
  io: ioMock,
}));

vi.mock("@/lib/auth-context", () => ({
  useAuth: useAuthMock,
}));

import { RealtimeConnection } from "./realtime-connection";

const socketMock = {
  on: socketOnMock,
  off: socketOffMock,
  disconnect: disconnectMock,
};

function authenticatedState(
  organizationId = "org-1",
  userId = "user-1",
) {
  return {
    status: "authenticated",
    user: { id: userId, name: "Test User", email: "test@example.com" },
    selectedOrganization: {
      id: organizationId,
      name: "Test Organization",
      slug: "test-organization",
      currencyCode: "INR",
      timezone: "Asia/Kolkata",
      role: "OWNER",
    },
  };
}

function createHarness() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <RealtimeConnection>{children}</RealtimeConnection>
      </QueryClientProvider>
    );
  }

  return { queryClient, invalidateSpy, Wrapper };
}

function fireSocketEvent(event: string) {
  const handler = handlers.get(event);

  if (!handler) {
    throw new Error(`No handler registered for socket event: ${event}`);
  }

  act(() => {
    handler();
  });
}

beforeEach(() => {
  handlers.clear();

  socketOnMock.mockReset();
  socketOffMock.mockReset();
  disconnectMock.mockReset();
  ioMock.mockReset();
  useAuthMock.mockReset();

  socketOnMock.mockImplementation(
    (event: string, handler: (...args: unknown[]) => void) => {
      handlers.set(event, handler);
      return socketMock;
    },
  );

  socketOffMock.mockImplementation(
    (event: string, handler: (...args: unknown[]) => void) => {
      if (handlers.get(event) === handler) {
        handlers.delete(event);
      }
      return socketMock;
    },
  );

  ioMock.mockReturnValue(socketMock);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("RealtimeConnection", () => {
  it("does not create a socket while authentication is loading", () => {
    useAuthMock.mockReturnValue({
      status: "loading",
      user: null,
      selectedOrganization: null,
    });

    const { Wrapper } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).not.toHaveBeenCalled();
  });

  it("does not create a socket without an authenticated user", () => {
    useAuthMock.mockReturnValue({
      status: "authenticated",
      user: null,
      selectedOrganization: {
        id: "org-1",
        name: "Organization",
      },
    });

    const { Wrapper } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).not.toHaveBeenCalled();
  });

  it("does not create a socket without a selected organization", () => {
    useAuthMock.mockReturnValue({
      status: "authenticated",
      user: { id: "user-1" },
      selectedOrganization: null,
    });

    const { Wrapper } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).not.toHaveBeenCalled();
  });

  it("connects with credentials and the selected organization", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenCalledWith(
      expect.any(String),
      {
        withCredentials: true,
        auth: { organizationId: "org-1" },
        reconnection: true,
      },
    );
  });

  it("registers all supported realtime event listeners", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(socketOnMock).toHaveBeenCalledTimes(6);

    expect([...handlers.keys()]).toEqual(
      expect.arrayContaining([
        "connect",
        "order:created",
        "order:updated",
        "inventory:adjusted",
        "notification:new",
        "notification:read",
      ]),
    );
  });

  it("invalidates order and analytics queries for order events", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper, invalidateSpy } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    fireSocketEvent("order:created");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["orders", "org-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-1"],
    });

    invalidateSpy.mockClear();

    fireSocketEvent("order:updated");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["orders", "org-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-1"],
    });
  });

  it("invalidates inventory and analytics queries for inventory events", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper, invalidateSpy } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    fireSocketEvent("inventory:adjusted");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["inventory", "org-1"],
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["dashboard-analytics", "org-1"],
    });
  });

  it("invalidates only the current user's organization-scoped notification query", () => {
    useAuthMock.mockReturnValue(authenticatedState("org-1", "user-1"));

    const { Wrapper, invalidateSpy } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    const expectedKey = ["notifications", "org-1", "user-1"];

    fireSocketEvent("notification:new");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: expectedKey,
    });

    invalidateSpy.mockClear();

    fireSocketEvent("notification:read");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: expectedKey,
    });
  });

  it("refreshes notifications after reconnecting", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper, invalidateSpy } = createHarness();

    render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    fireSocketEvent("connect");

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["notifications", "org-1", "user-1"],
    });
  });

  it("removes every listener and disconnects on unmount", () => {
    useAuthMock.mockReturnValue(authenticatedState());

    const { Wrapper } = createHarness();

    const view = render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    const registeredEvents = [...handlers.keys()];

    view.unmount();

    expect(socketOffMock).toHaveBeenCalledTimes(6);
    expect(disconnectMock).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);

    expect(socketOffMock.mock.calls.map(([event]) => event)).toEqual(
      expect.arrayContaining(registeredEvents),
    );
  });

  it("disconnects the previous organization socket when organization changes", () => {
    let currentState = authenticatedState("org-1", "user-1");
    useAuthMock.mockImplementation(() => currentState);

    const { Wrapper } = createHarness();

    const view = render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        auth: { organizationId: "org-1" },
      }),
    );

    currentState = authenticatedState("org-2", "user-1");

    view.rerender(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(disconnectMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenCalledTimes(2);
    expect(ioMock).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({
        auth: { organizationId: "org-2" },
      }),
    );
  });

  it("disconnects when the user becomes unauthenticated", () => {
    let currentState: ReturnType<typeof authenticatedState> | {
      status: string;
      user: null;
      selectedOrganization: null;
    } = authenticatedState();

    useAuthMock.mockImplementation(() => currentState);

    const { Wrapper } = createHarness();

    const view = render(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(ioMock).toHaveBeenCalledTimes(1);

    currentState = {
      status: "unauthenticated",
      user: null,
      selectedOrganization: null,
    };

    view.rerender(
      <Wrapper>
        <div>Application</div>
      </Wrapper>,
    );

    expect(disconnectMock).toHaveBeenCalledTimes(1);
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(handlers.size).toBe(0);
  });
});
