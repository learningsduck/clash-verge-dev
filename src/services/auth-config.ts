/**
 * 认证后端配置
 * 本地开发：.env.development 中 VITE_AUTH_API_BASE_URL=http://localhost:3001
 * 生产/远程：可设为实际后端地址，如 http://91.149.239.42:3001
 */
export const AUTH_API_BASE_URL =
  import.meta.env.VITE_AUTH_API_BASE_URL ?? "http://localhost:3001";

export const AUTH_ENDPOINTS = {
  sendSms: `${AUTH_API_BASE_URL}/auth/sms/send`,
  login: `${AUTH_API_BASE_URL}/auth/sms/login`,
  me: `${AUTH_API_BASE_URL}/auth/me`,
  logout: `${AUTH_API_BASE_URL}/auth/logout`,
} as const;
