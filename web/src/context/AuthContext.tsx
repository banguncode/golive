import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { router } from "@inertiajs/react";
import { api, setCsrfToken, type User } from "@/lib/api";

export interface SharedAuthProps {
  auth?: {
    user: User;
    csrfToken: string;
  } | null;
  needsSetup?: boolean;
}

interface AuthContextValue {
  user: User | null;
  needsSetup: boolean;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  setup: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (u: User) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children, initial }: { children: ReactNode; initial?: SharedAuthProps }) {
  const hasInitial = initial !== undefined && ("auth" in initial || "needsSetup" in initial);
  const [user, setUser] = useState<User | null>(() => {
    if (initial?.auth?.csrfToken) {
      setCsrfToken(initial.auth.csrfToken);
    }
    return initial?.auth?.user ?? null;
  });
  const [needsSetup, setNeedsSetup] = useState<boolean>(Boolean(initial?.needsSetup));
  const [loading, setLoading] = useState<boolean>(!hasInitial);

  const refresh = useCallback(async () => {
    try {
      const status = await api.setupStatus();
      setNeedsSetup(status.needsSetup);
      if (status.needsSetup) {
        setUser(null);
        setCsrfToken("");
        return;
      }
      const me = await api.me();
      setUser(me.user);
      setCsrfToken(me.csrfToken);
    } catch {
      setUser(null);
      setCsrfToken("");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasInitial) {
      void refresh();
    }
  }, [hasInitial, refresh]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    setCsrfToken(res.csrfToken);
    setUser(res.user);
    setNeedsSetup(false);
  }, []);

  const setup = useCallback(async (username: string, password: string) => {
    const res = await api.setup(username, password);
    setCsrfToken(res.csrfToken);
    setUser(res.user);
    setNeedsSetup(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setCsrfToken("");
      setUser(null);
      router.visit("/signin", { replace: true });
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, needsSetup, loading, login, setup, logout, setUser, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
