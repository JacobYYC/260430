## 本地开发代理（方舟图生图 + 图片代理）

本项目通过本地 Node.js 代理调用火山方舟 **图片生成 / 图生图** 接口（Seedream），避免浏览器 CORS，并隐藏 **ARK API Key**。

- **前端**：`POST /api/ark/images/generations`（同源）
- **代理**：使用 `Authorization: Bearer <ARK_API_KEY>` 转发至 `https://ark.cn-beijing.volces.com/api/v3/images/generations`
- **图片代理**：`GET /api/proxy-image?url=` 用于在页面中加载跨域结果图

说明：方舟接口使用 **API Key（Bearer）**，不再使用旧版「视觉智能」服务的 **AK/SK 签名**。

### 1) 配置环境变量

复制 `.env.example` 为 `.env`，至少填写：

- `ARK_API_KEY`：方舟控制台「API Key 管理」中创建的密钥

可选：

- `ARK_IMAGE_MODEL`：模型 ID（默认 `doubao-seedream-4-5-251128`，请与控制台已开通模型一致）
- `PORT`：本地端口（默认 `5174`）

### 2) 启动开发服务

```bash
npm install
npm run dev
```

浏览器打开：`http://localhost:5174/`（端口见 `.env`）

### 代理接口

- `POST /api/ark/images/generations` — 图生图（请求体含 `prompt`、`images` 等，由服务端映射为上游 `image` 字段并固定 `watermark: false`）
- `GET /api/proxy-image` — 拉取远程图片字节（供预览/下载）
