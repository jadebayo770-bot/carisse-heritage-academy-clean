import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { api } from "@/lib/api";

const AuthContext = createContext(null);

export const HOME_BY_ROLE = {
  ADMIN: "/admin/dashboard",
  TEACHER: "/teacher/dashboard",
  PARENT: "/portal/dashboard",
};

export const LOGIN_BY_ROLE = {
  ADMIN: "/admin/login",
  TEACHER: "/teacher/login",
  PARENT: "/portal/login",
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await api.get("/auth/me");
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const login = useCallback(async ({ identifier, password, remember = false }) => {
    const data = await api.post("/auth/login", { identifier, password, remember });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Signing out locally still clears the screen if the server is unreachable.
    }
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      logout,
      refresh,
      setUser,
      can: (permission) => Boolean(user?.permissions?.includes(permission)),
    }),
    [user, loading, login, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export function FullPageLoader({ label = "Checking your session…" }) {
  return (
    <div className="ptSessionLoader" role="status" aria-live="polite">
      <span className="ptSpinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

/** Route guard: requires a signed-in user with the given role. */
export function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!user) {
    const target = LOGIN_BY_ROLE[role] || "/portal/login";
    return <Navigate to={target} replace state={{ from: location.pathname }} />;
  }
  if (role && user.role !== role) {
    return <Navigate to={HOME_BY_ROLE[user.role] || "/"} replace />;
  }
  return children;
}
