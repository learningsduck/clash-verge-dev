import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  getCurrentUser,
  getAuthToken,
  clearAuthToken,
  logoutApi,
  type UserInfo,
} from "@/services/auth-api";
import { showNotice } from "@/services/notice-service";

interface AuthContextType {
  isAuthenticated: boolean;
  user: UserInfo | null;
  loading: boolean;
  checkAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const checkAuth = async () => {
    const token = getAuthToken();
    if (!token) {
      setIsAuthenticated(false);
      setUser(null);
      setLoading(false);
      return;
    }
    const AUTH_CHECK_TIMEOUT_MS = 5000;
    try {
      const result = await Promise.race([
        getCurrentUser(),
        new Promise<{ success: false; error?: string }>((resolve) =>
          setTimeout(() => resolve({ success: false, error: "连接后端超时" }), AUTH_CHECK_TIMEOUT_MS),
        ),
      ]);
      if (result.success && result.user) {
        setIsAuthenticated(true);
        setUser(result.user);
      } else {
        setIsAuthenticated(false);
        setUser(null);
        if (result.code === "SESSION_REPLACED") {
          showNotice.error("auth.login.messages.sessionReplaced");
        }
      }
    } catch (e) {
      setIsAuthenticated(false);
      setUser(null);
    }
    setLoading(false);
  };

  const logout = async () => {
    await logoutApi();
    setIsAuthenticated(false);
    setUser(null);
  };

  useEffect(() => {
    checkAuth();
    // 定期检查（每 5 分钟），用于检测是否被踢线
    const interval = setInterval(() => {
      if (isAuthenticated) {
        checkAuth();
      }
    }, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <AuthContext.Provider value={{ isAuthenticated, user, loading, checkAuth, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
