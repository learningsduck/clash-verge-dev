import { Router, type Request, type Response } from "express";
import jwt from "jsonwebtoken";
import { nanoid } from "nanoid";
import { config } from "../config.js";
import * as db from "../db/index.js";
import { authMiddleware, type JwtPayload } from "../middleware/auth.js";
import { sendSmsCode } from "../services/sms.js";

const router: Router = Router();
const { jwt: jwtConfig, sms: smsConfig } = config;

/** 发送验证码 */
router.post("/sms/send", (req: Request, res: Response) => {
  const phone = normalizePhone((req.body?.phone as string) ?? "");
  if (!phone) {
    res.status(400).json({ code: "INVALID_PHONE", message: "手机号不能为空" });
    return;
  }

  const lastSend = db.getLatestSmsSendTime(phone);
  const now = Math.floor(Date.now() / 1000);
  if (lastSend != null && now - lastSend < smsConfig.sendIntervalSeconds) {
    res.status(429).json({
      code: "TOO_FREQUENT",
      message: `请 ${smsConfig.sendIntervalSeconds - (now - lastSend)} 秒后再试`,
    });
    return;
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = now + smsConfig.codeExpireSeconds;
  db.saveSmsCode(phone, code, expiresAt);

  sendSmsCode(phone, code).then((result) => {
    if (!result.success) {
      res.status(500).json({ code: "SMS_FAILED", message: result.message ?? "发送失败" });
      return;
    }
    res.json({ success: true, message: "验证码已发送", expireIn: smsConfig.codeExpireSeconds });
  });
});

/** 手机号+验证码登录（单设备：新登录会踢掉旧会话） */
router.post("/sms/login", (req: Request, res: Response) => {
  const phone = normalizePhone((req.body?.phone as string) ?? "");
  const code = (req.body?.code as string) ?? "";
  const deviceId = (req.body?.device_id as string) ?? "";

  if (!phone || !code) {
    res.status(400).json({ code: "INVALID_INPUT", message: "手机号和验证码不能为空" });
    return;
  }

  const record = db.getLatestSmsCode(phone);
  const now = Math.floor(Date.now() / 1000);
  if (!record || record.expires_at < now) {
    res.status(400).json({ code: "CODE_EXPIRED", message: "验证码已过期，请重新获取" });
    return;
  }
  if (record.code !== code) {
    res.status(400).json({ code: "CODE_INVALID", message: "验证码错误" });
    return;
  }

  const user = db.findOrCreateUser(phone);
  const tokenId = nanoid(32);
  db.createSession(user.id, tokenId, deviceId || "unknown");
  db.invalidateOtherSessions(user.id, tokenId);

  const payload: JwtPayload = { tokenId, userId: user.id, phone: user.phone };
  const accessToken = jwt.sign(payload, jwtConfig.secret, {
    expiresIn: jwtConfig.expiresIn as jwt.SignOptions["expiresIn"],
  });

  res.json({
    access_token: accessToken,
    expires_in: 604800, // 7d in seconds，可按 JWT 实际过期算
    user: { id: user.id, phone: user.phone },
  });
});

/** 校验 token / 获取当前用户（用于自动登录与踢线检测） */
router.get("/me", authMiddleware, (req: Request, res: Response) => {
  const payload = (req as Request & { user: JwtPayload }).user;
  const user = db.findUserByPhone(payload.phone);
  if (!user) {
    res.status(401).json({ code: "USER_NOT_FOUND", message: "用户不存在" });
    return;
  }
  res.json({ user: { id: user.id, phone: user.phone } });
});

/** 登出（使当前 token 失效） */
router.post("/logout", authMiddleware, (req: Request, res: Response) => {
  const payload = (req as Request & { user: JwtPayload }).user;
  db.deleteSession(payload.tokenId);
  res.json({ success: true });
});

function normalizePhone(phone: string): string {
  return phone.replace(/\s+/g, "").trim();
}

export default router;
