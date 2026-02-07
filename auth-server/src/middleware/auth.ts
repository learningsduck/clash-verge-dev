import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import * as db from "../db/index.js";

export type JwtPayload = { tokenId: string; userId: number; phone: string };

export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ code: "UNAUTHORIZED", message: "缺少或无效的 Authorization" });
    return;
  }
  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JwtPayload;
    const session = db.findSessionByTokenId(decoded.tokenId);
    if (!session) {
      res.status(401).json({ code: "SESSION_REPLACED", message: "您的账号已在其他设备登录" });
      return;
    }
    (req as Request & { user: JwtPayload }).user = decoded;
    next();
  } catch {
    res.status(401).json({ code: "UNAUTHORIZED", message: "token 无效或已过期" });
  }
}
