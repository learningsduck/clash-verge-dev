import { fetch } from "@tauri-apps/plugin-http";
import { AUTH_ENDPOINTS } from "./auth-config.js";

export interface LoginResponse {
  access_token: string;
  expires_in: number;
  user: { id: number; phone: string };
}

export interface UserInfo {
  id: number;
  phone: string;
}

export interface AuthError {
  code: string;
  message: string;
}

/**
 * 发送短信验证码
 */
export async function sendSmsCode(phone: string): Promise<{ success: boolean; message?: string }> {
  try {
    const response = await fetch(AUTH_ENDPOINTS.sendSms, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      return { success: false, message: `请求异常 (${response.status})，请检查网络或后端地址` };
    }
    if (!response.ok) {
      const err = data as AuthError;
      return { success: false, message: err?.message || "发送失败" };
    }
    return { success: true, message: (data as { message?: string }).message };
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[auth-api] sendSmsCode failed:", error);
    return { success: false, message: msg || "网络错误" };
  }
}

/**
 * 手机号 + 验证码登录
 */
export async function loginWithSms(
  phone: string,
  code: string,
  deviceId: string,
): Promise<{ success: boolean; data?: LoginResponse; error?: string }> {
  try {
    const response = await fetch(AUTH_ENDPOINTS.login, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, code, device_id: deviceId }),
    });
    const data = await response.json();
    if (!response.ok) {
      const err = data as AuthError;
      return { success: false, error: err.message || "登录失败" };
    }
    return { success: true, data: data as LoginResponse };
  } catch (error: any) {
    return { success: false, error: error.message || "网络错误" };
  }
}

/** 管理员本地登录使用的 token，不请求后端 */
export const ADMIN_LOCAL_TOKEN = "clash_verge_admin_local";

const ADMIN_USER: UserInfo = { id: 0, phone: "admin" };

/**
 * 校验 token / 获取当前用户（用于自动登录和踢线检测）
 */
export async function getCurrentUser(): Promise<{ success: boolean; user?: UserInfo; error?: string; code?: string }> {
  const token = getAuthToken();
  if (!token) {
    return { success: false, error: "未登录" };
  }
  if (token === ADMIN_LOCAL_TOKEN) {
    return { success: true, user: ADMIN_USER };
  }
  try {
    const response = await fetch(AUTH_ENDPOINTS.me, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    if (!response.ok) {
      const err = data as AuthError;
      // SESSION_REPLACED 表示被踢线
      if (err.code === "SESSION_REPLACED") {
        clearAuthToken();
        return { success: false, error: "您的账号已在其他设备登录", code: "SESSION_REPLACED" };
      }
      clearAuthToken();
      return { success: false, error: err.message || "token 无效" };
    }
    return { success: true, user: (data as { user: UserInfo }).user };
  } catch (error: any) {
    return { success: false, error: error.message || "网络错误" };
  }
}

/**
 * 登出
 */
export async function logout(): Promise<void> {
  const token = getAuthToken();
  if (token && token !== ADMIN_LOCAL_TOKEN) {
    try {
      await fetch(AUTH_ENDPOINTS.logout, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // 忽略登出失败
    }
  }
  clearAuthToken();
}

/**
 * 从 auth-api 导出 logout，供 AuthProvider 使用
 */
export { logout as logoutApi };

/**
 * Token 存储（使用 localStorage，后续可改为 Tauri 安全存储）
 */
const TOKEN_KEY = "clash_verge_auth_token";
const USER_KEY = "clash_verge_auth_user";

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string, user?: UserInfo): void {
  localStorage.setItem(TOKEN_KEY, token);
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearAuthToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser(): UserInfo | null {
  const stored = localStorage.getItem(USER_KEY);
  return stored ? JSON.parse(stored) : null;
}
