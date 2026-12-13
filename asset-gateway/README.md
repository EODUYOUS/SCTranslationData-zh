# SC Asset Gateway (`assets.283-studio.org`)

Cloudflare Worker + R2 自有游戏资源网关，为 `SC Translation Studio`、`SCTranslationData-zh` 与 `ShinyColors-zh` 官服直采提供统一的剧情 JSON、高清卡图、总目录与完整演出素材托管。

## 接口一览

| 方法与路径 | 鉴权 | 说明 |
| :--- | :--- | :--- |
| `GET /health` | 公开 | 网关探活与当前归档开关状态 |
| `GET /catalog`（兼容 `/name`） | 公开 | 返回合并后的卡片/活动总目录（自采覆盖项优先于基础目录） |
| `GET/HEAD /assets/<relPath>` | 公开 | 读取 R2 素材（支持 `Range / 206` 与 CORS）；未命中且开启 `ALLOW_FALLBACK_ARCHIVE` 时自动回源拉取并永久归档入 R2 |
| `PUT /api/upload/<relPath>` | `Bearer ADMIN_TOKEN` | 接收官服直采或 `sync-to-r2.mjs` 上传的剧情 JSON、高清卡图、Spine/音频并写入 R2 |
| `POST /api/catalog/upsert` | `Bearer ADMIN_TOKEN` | 将自采新卡/活动元数据写入 R2 `meta/catalog-overrides.json` |
| `GET /api/status` | `Bearer ADMIN_TOKEN` | 查询自定义目录覆盖计数与最后更新时间 |

## 3 步部署上线

确保你已在 Cloudflare 控制台：
1. 域名 `283-studio.org` 状态为 **Active**；
2. 已在 **R2 Object Storage** 创建名为 `sc-assets` 的存储桶。

然后在本目录（`D:\SCTranslationData-zh\asset-gateway`）执行：

```powershell
pnpm install
# 1. 浏览器登录 Cloudflare 授权
npx wrangler login
# 2. 设置管理员上传密钥（自行输入一串随机强密码，不入库）
npx wrangler secret put ADMIN_TOKEN
# 3. 部署上线（自动绑定 assets.283-studio.org DNS 与 HTTPS）
npx wrangler deploy
```

## 使用改造版 `temporal 1.0` R2 同步器

```powershell
$env:SC_GATEWAY_TOKEN = "<你的 ADMIN_TOKEN>"

# 同步单话全套演出素材（含剧情 JSON、背景、Spine/atlas、语音、BGM、UI 图集）
node tools/sync-to-r2.mjs story produce_events/200302201

# 同步单张 P 卡 / S 卡高清卡图与图标
node tools/sync-to-r2.mjs card 1040010010 --kind produce
node tools/sync-to-r2.mjs card 2040010290 --kind support

# 把本地已提取的 assets 目录一键校验并推入 R2
node tools/sync-to-r2.mjs dir "D:\path\to\assets"
```

未来若完全脱离第三方回源，只需在 `wrangler.toml` 将 `ALLOW_FALLBACK_ARCHIVE` 设为 `"false"` 并重新 `npx wrangler deploy`。
