import { Person, PhoneAndroid, VpnKey } from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CircularProgress,
  Link,
  TextField,
  Typography,
  useTheme,
} from "@mui/material";
import { useLockFn } from "ahooks";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { BasePage } from "@/components/base";
import { useAuth } from "@/providers/auth-provider";
import {
  sendSmsCode,
  loginWithSms,
  setAuthToken,
  ADMIN_LOCAL_TOKEN,
} from "@/services/auth-api";
import { showNotice } from "@/services/notice-service";
import { useThemeMode } from "@/services/states";
import getSystem from "@/utils/get-system";

const LoginPage = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { checkAuth } = useAuth();
  const theme = useTheme();
  const mode = useThemeMode();
  const isDark = mode !== "light";

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [countdown, setCountdown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendCodeError, setSendCodeError] = useState("");
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [adminUsername, setAdminUsername] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminError, setAdminError] = useState("");
  const [adminLoading, setAdminLoading] = useState(false);

  const ADMIN_ACCOUNT = "zhuifengbaba";
  const ADMIN_PASSWORD = "zjy688";

  // 生成设备 ID（简单实现，可用 Tauri 获取更精确的设备信息）
  const getDeviceId = () => {
    const stored = localStorage.getItem("clash_verge_device_id");
    if (stored) return stored;
    const deviceId = `${getSystem()}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    localStorage.setItem("clash_verge_device_id", deviceId);
    return deviceId;
  };

  // 倒计时
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  // 发送验证码：先立即显示加载状态，再校验和请求（登录页无 NoticeManager，错误在页面内显示）
  const handleSendCode = useLockFn(async () => {
    setSendCodeError("");
    setSending(true);
    const trimmedPhone = phone.replace(/\s+/g, "").trim();
    if (!trimmedPhone) {
      setSending(false);
      setSendCodeError(t("auth.login.messages.phoneRequired"));
      showNotice.error("auth.login.messages.phoneRequired");
      return;
    }
    if (!/^1[3-9]\d{9}$/.test(trimmedPhone)) {
      setSending(false);
      setSendCodeError(t("auth.login.messages.phoneInvalid"));
      showNotice.error("auth.login.messages.phoneInvalid");
      return;
    }
    try {
      const result = await sendSmsCode(trimmedPhone);
      if (result.success) {
        showNotice.success("auth.login.messages.codeSent");
        setCountdown(60);
      } else {
        const msg = result.message ?? t("auth.login.messages.codeSendFailed");
        setSendCodeError(msg);
        showNotice.error(msg);
        setCountdown(10);
      }
    } catch (e: any) {
      const msg = e?.message ?? t("auth.login.messages.codeSendFailed");
      setSendCodeError(msg);
      showNotice.error(msg);
      setCountdown(10);
    } finally {
      setSending(false);
    }
  });

  // 管理员登录（免手机验证）
  const handleAdminLogin = useLockFn(async () => {
    setAdminError("");
    if (!adminUsername.trim() || !adminPassword) {
      setAdminError("请输入管理员账号和密码");
      return;
    }
    setAdminLoading(true);
    if (adminUsername.trim() === ADMIN_ACCOUNT && adminPassword === ADMIN_PASSWORD) {
      setAuthToken(ADMIN_LOCAL_TOKEN, { id: 0, phone: "admin" });
      await checkAuth();
      showNotice.success("管理员登录成功");
      navigate("/");
    } else {
      setAdminError("账号或密码错误");
    }
    setAdminLoading(false);
  });

  // 登录
  const handleLogin = useLockFn(async () => {
    if (!phone.trim() || !code.trim()) {
      showNotice.error("auth.login.messages.phoneAndCodeRequired");
      return;
    }
    setLoading(true);
    const result = await loginWithSms(phone.replace(/\s+/g, ""), code.trim(), getDeviceId());
    setLoading(false);
    if (result.success && result.data) {
      setAuthToken(result.data.access_token, result.data.user);
      await checkAuth();
      showNotice.success("auth.login.messages.loginSuccess");
      navigate("/");
    } else {
      showNotice.error("auth.login.messages.loginFailed");
    }
  });

  return (
    <BasePage title={t("auth.login.page.title")}>
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          minHeight: "calc(100vh - 100px)",
        }}
      >
        <Card
          sx={{
            width: "100%",
            maxWidth: 400,
            p: 4,
            borderRadius: 2,
            backgroundColor: isDark ? "#282a36" : "#ffffff",
          }}
        >
          <Typography variant="h5" sx={{ mb: 3, textAlign: "center", fontWeight: 600 }}>
            {t("auth.login.page.title")}
          </Typography>

          <Box sx={{ mb: 2 }}>
            <TextField
              fullWidth
              label={t("auth.login.fields.phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="请输入手机号"
              InputProps={{
                startAdornment: <PhoneAndroid sx={{ mr: 1, color: "text.secondary" }} />,
              }}
              disabled={loading}
            />
          </Box>

          <Box sx={{ mb: 3, display: "flex", gap: 1 }}>
            <TextField
              fullWidth
              label={t("auth.login.fields.code")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="请输入验证码"
              InputProps={{
                startAdornment: <VpnKey sx={{ mr: 1, color: "text.secondary" }} />,
              }}
              disabled={loading}
              onKeyPress={(e) => {
                if (e.key === "Enter") {
                  handleLogin();
                }
              }}
            />
            <Button
              variant="outlined"
              onClick={handleSendCode}
              disabled={countdown > 0 || sending || loading}
              sx={{
                minWidth: 120,
                ...((countdown > 0 || sending) && {
                  color: "text.secondary",
                  borderColor: "action.disabled",
                  backgroundColor: "action.hover",
                }),
              }}
            >
              {sending ? (
                <CircularProgress size={20} />
              ) : countdown > 0 ? (
                t("auth.login.actions.resendInSeconds", { count: countdown })
              ) : (
                t("auth.login.actions.sendCode")
              )}
            </Button>
          </Box>
          {sendCodeError ? (
            <Typography variant="caption" sx={{ color: "error.main", display: "block", mb: 2 }}>
              {sendCodeError}
            </Typography>
          ) : null}

          <Button
            fullWidth
            variant="contained"
            size="large"
            onClick={handleLogin}
            disabled={loading}
            sx={{ mb: 2 }}
          >
            {loading ? (
              <CircularProgress size={24} color="inherit" />
            ) : (
              t("auth.login.actions.login")
            )}
          </Button>

          <Typography variant="caption" sx={{ display: "block", textAlign: "center", color: "text.secondary" }}>
            {t("auth.login.hint")}
          </Typography>

          <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: "divider" }}>
            {!showAdminForm ? (
              <Link
                component="button"
                variant="caption"
                onClick={() => setShowAdminForm(true)}
                sx={{ cursor: "pointer", color: "text.secondary" }}
              >
                管理员登录
              </Link>
            ) : (
              <Box>
                <Typography variant="caption" sx={{ color: "text.secondary", mb: 1, display: "block" }}>
                  管理员账号密码登录（免手机验证）
                </Typography>
                <TextField
                  fullWidth
                  size="small"
                  label="账号"
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="管理员账号"
                  InputProps={{
                    startAdornment: <Person sx={{ mr: 1, color: "text.secondary", fontSize: 20 }} />,
                  }}
                  disabled={adminLoading || loading}
                  sx={{ mb: 1.5 }}
                />
                <TextField
                  fullWidth
                  size="small"
                  type="password"
                  label="密码"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="管理员密码"
                  InputProps={{
                    startAdornment: <VpnKey sx={{ mr: 1, color: "text.secondary", fontSize: 20 }} />,
                  }}
                  disabled={adminLoading || loading}
                  onKeyDown={(e) => e.key === "Enter" && handleAdminLogin()}
                  sx={{ mb: 1 }}
                />
                {adminError ? (
                  <Typography variant="caption" sx={{ color: "error.main", display: "block", mb: 1 }}>
                    {adminError}
                  </Typography>
                ) : null}
                <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                  <Button
                    variant="outlined"
                    size="small"
                    onClick={handleAdminLogin}
                    disabled={adminLoading || loading}
                  >
                    {adminLoading ? <CircularProgress size={18} /> : "管理员登录"}
                  </Button>
                  <Link
                    component="button"
                    variant="caption"
                    onClick={() => {
                      setShowAdminForm(false);
                      setAdminError("");
                      setAdminUsername("");
                      setAdminPassword("");
                    }}
                    sx={{ cursor: "pointer", color: "text.secondary" }}
                  >
                    返回普通登录
                  </Link>
                </Box>
              </Box>
            )}
          </Box>
        </Card>
      </Box>
    </BasePage>
  );
};

export default LoginPage;
