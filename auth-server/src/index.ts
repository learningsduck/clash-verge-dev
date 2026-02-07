import "dotenv/config";
import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { initDb } from "./db/index.js";
import authRoutes from "./routes/auth.js";

const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

app.use("/auth", authRoutes);

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

async function start() {
  await initDb();
  app.listen(config.port, () => {
    console.log(`[Auth Server] http://localhost:${config.port}`);
    console.log(`  - POST /auth/sms/send  发送验证码`);
    console.log(`  - POST /auth/sms/login 手机号+验证码登录`);
    console.log(`  - GET  /auth/me        校验 token / 当前用户（需 Authorization: Bearer <token>）`);
    console.log(`  - POST /auth/logout     登出`);
  });
}

start().catch((err) => {
  console.error("[Auth Server] 启动失败:", err);
  process.exit(1);
});
