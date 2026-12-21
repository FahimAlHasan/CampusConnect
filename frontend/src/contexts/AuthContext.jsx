import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

const AuthContext = createContext(null);

export function getDashboardPath(role) {
  switch (role) {
    case "admin":
      return "/admin-dashboard";
    case "instructor":
      return "/instructor";
    case "student":
    default:
      return "/student";
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const ensureCsrf = useCallback(async () => {
    await apiRequest("/api/auth/csrf/");
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest("/api/auth/me/");
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await ensureCsrf();
        const data = await apiRequest("/api/auth/me/");
        if (active) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [ensureCsrf]);

  const login = useCallback(
    async (identifier, password) => {
      await ensureCsrf();
      const data = await apiRequest("/api/auth/login/", {
        method: "POST",
        body: { identifier, password },
      });
      setUser(data.user);
      return data;
    },
    [ensureCsrf]
  );

  const register = useCallback(
    async (payload) => {
      await ensureCsrf();
      const data = await apiRequest("/api/auth/register/", {
        method: "POST",
        body: payload,
      });
      if (!data.pending_approval) {
        setUser(data.user);
      }
      return data;
    },
    [ensureCsrf]
  );

  const logout = useCallback(async () => {
    try {
      await ensureCsrf();
      await apiRequest("/api/auth/logout/", { method: "POST" });
    } finally {
      setUser(null);
    }
  }, [ensureCsrf]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
        updateUser: setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
