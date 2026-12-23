import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth-context";

const { apiRequestMock, setUnauthorizedHandlerMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
  setUnauthorizedHandlerMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  apiRequest: apiRequestMock,
  setUnauthorizedHandler: setUnauthorizedHandlerMock,
  ApiError: class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
      super(message);
      this.status = status;
    }
  },
}));

type Session = {
  user: { id: string; name: string; email: string };
  organizations: {
    id: string;
    name: string;
    slug: string;
    currencyCode: string;
    timezone: string;
    role: "OWNER";
  }[];
  expiresAt: string;
};

function createSession(userId: string): Session {
  return {
    user: {
      id: userId,
      name: `User ${userId}`,
      email: `${userId}@example.com`,
    },
    organizations: [
      {
        id: `org-${userId}`,
        name: `Organization ${userId}`,
        slug: `organization-${userId}`,
        currencyCode: "INR",
        timezone: "Asia/Kolkata",
        role: "OWNER",
      },
    ],
    expiresAt: "2027-01-01T00:00:00.000Z",
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}

let currentAuth: ReturnType<typeof useAuth> | null = null;
let unauthorizedHandler: (() => void) | null = null;

function Probe() {
  const context = useAuth();

  useEffect(() => {
    currentAuth = context;
  }, [context]);

  return null;
}

function renderProvider() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Probe />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

function auth(): ReturnType<typeof useAuth> {
  if (!currentAuth) {
    throw new Error("AuthProvider has not rendered.");
  }

  return currentAuth;
}

beforeEach(() => {
  currentAuth = null;
  unauthorizedHandler = null;

  apiRequestMock.mockReset();
  setUnauthorizedHandlerMock.mockReset();

  setUnauthorizedHandlerMock.mockImplementation(
    (handler: (() => void) | null) => {
      unauthorizedHandler = handler;
    },
  );
});

afterEach(() => {
  cleanup();
  currentAuth = null;
});

describe("AuthProvider request ordering", () => {
  it("does not let an old session restore overwrite a newer login", async () => {
    const restore = deferred<Session>();
    const loginSession = createSession("login");

    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/api/v1/auth/session") return restore.promise;
      if (path === "/api/v1/auth/login") return Promise.resolve(loginSession);
      throw new Error(`Unexpected request: ${path}`);
    });

    renderProvider();

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith("/api/v1/auth/session");
    });

    await act(async () => {
      await auth().login({ email: "login@example.com", password: "password" });
    });

    expect(auth().user?.id).toBe("login");

    await act(async () => {
      restore.resolve(createSession("stale"));
      await restore.promise;
    });

    expect(auth().user?.id).toBe("login");
    expect(auth().status).toBe("authenticated");
  });

  it("does not let a pending refresh restore a session after logout", async () => {
    const refresh = deferred<Session>();
    const initialSession = createSession("initial");

    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/api/v1/auth/session") {
        return refresh.promise;
      }

      if (path === "/api/v1/auth/logout") {
        return Promise.resolve({ loggedOut: true });
      }

      throw new Error(`Unexpected request: ${path}`);
    });

    renderProvider();

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledWith("/api/v1/auth/session");
    });

    await act(async () => {
      refresh.resolve(initialSession);
      await refresh.promise;
    });

    expect(auth().user?.id).toBe("initial");

    const pendingRefresh = deferred<Session>();
    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/api/v1/auth/session") return pendingRefresh.promise;
      if (path === "/api/v1/auth/logout") {
        return Promise.resolve({ loggedOut: true });
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    let refreshPromise!: Promise<void>;

    act(() => {
      refreshPromise = auth().refreshSession();
    });

    await waitFor(() => {
      expect(apiRequestMock).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      await auth().logout();
    });

    await act(async () => {
      pendingRefresh.resolve(createSession("stale-refresh"));
      await pendingRefresh.promise;
      await refreshPromise;
    });

    expect(auth().user).toBeNull();
    expect(auth().status).toBe("unauthenticated");
  });

  it("does not let a late logout clear a newer successful login", async () => {
    const logoutRequest = deferred<{ loggedOut: boolean }>();
    const initialSession = createSession("initial");
    const loginSession = createSession("new-login");

    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/api/v1/auth/session") {
        return Promise.resolve(initialSession);
      }

      if (path === "/api/v1/auth/logout") {
        return logoutRequest.promise;
      }

      if (path === "/api/v1/auth/login") {
        return Promise.resolve(loginSession);
      }

      throw new Error(`Unexpected request: ${path}`);
    });

    renderProvider();

    await waitFor(() => {
      expect(auth().user?.id).toBe("initial");
    });

    let logoutPromise!: Promise<void>;

    act(() => {
      logoutPromise = auth().logout();
    });

    await act(async () => {
      await auth().login({
        email: "new-login@example.com",
        password: "password",
      });
    });

    expect(auth().user?.id).toBe("new-login");

    await act(async () => {
      logoutRequest.resolve({ loggedOut: true });
      await logoutPromise;
    });

    expect(auth().user?.id).toBe("new-login");
    expect(auth().status).toBe("authenticated");
  });

  it("does not restore a pending session after an unauthorized event", async () => {
    const restore = deferred<Session>();

    apiRequestMock.mockImplementation((path: string) => {
      if (path === "/api/v1/auth/session") return restore.promise;
      throw new Error(`Unexpected request: ${path}`);
    });

    renderProvider();

    await waitFor(() => {
      expect(unauthorizedHandler).toBeTypeOf("function");
    });

    act(() => {
      unauthorizedHandler?.();
    });

    expect(auth().user).toBeNull();
    expect(auth().status).toBe("unauthenticated");

    await act(async () => {
      restore.resolve(createSession("stale"));
      await restore.promise;
    });

    expect(auth().user).toBeNull();
    expect(auth().status).toBe("unauthenticated");
  });
});
