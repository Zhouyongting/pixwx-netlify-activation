# PixWX Netlify 首次激活服务

这套子项目用于部署到 `Netlify`，提供两件事：

1. 给客户签发首次联网激活用的 `Pix Token`
2. 客户第一次联网激活后，返回一个机器绑定的离线授权码

激活成功后，`PixWX` 主程序会把返回的离线授权码保存到本地，之后直接走本地验签，不需要每次联网访问 `Netlify`。

## 目录说明

- `public/index.html`
  - 简单管理页，可直接在浏览器里生成 `Pix Token` 和测试激活
- `netlify/functions/admin-issue-token.mjs`
  - 生成 `Pix Token`
- `netlify/functions/activate.mjs`
  - 客户首次联网激活接口
- `netlify/functions/_lib/license.mjs`
  - 签名、验签和激活记录存储

## 部署步骤

1. 在 `Netlify` 新建站点
2. Base directory 选择：`netlify-activation`
3. Build command 留空
4. Publish directory 填：`public`
5. Functions directory 使用 `netlify.toml` 默认值即可

## 环境变量

在 `Netlify` 站点环境变量中配置：

- `PIXWX_ADMIN_SECRET`
  - 管理口令，只在生成 `Pix Token` 时使用
- `PIXWX_LICENSE_PRIVATE_KEY`
  - 你本地 `build/license/private.pem` 的完整内容
- `PIXWX_LICENSE_PUBLIC_KEY`
  - 可选；如果不填，函数会自动从私钥推导公钥

`PIXWX_LICENSE_PRIVATE_KEY` 支持直接粘贴 PEM 多行内容。如果 `Netlify` 环境变量界面自动把换行变成 `\n`，代码里也会自动还原。

## 使用流程

### 1. 你自己签发 Pix Token

部署完成后，打开你的站点首页，例如：

`https://your-site.netlify.app`

在“签发 Pix Token”里输入：

- 管理口令
- 客户名称
- 有效天数
- 机器指纹（可选）
- 功能标记

点击“生成 Pix Token”。

### 2. 客户在 PixWX 里首次联网激活

在 `PixWX` 设置页：

- 授权码：填 `Pix Token`
- 授权服务地址：填你的 Netlify 站点地址，例如 `https://your-site.netlify.app`
- 点击“联网激活”

激活成功后，程序会自动把 `Pix Token` 换成机器绑定的离线授权码。

### 3. 后续离线使用

后续启动引擎时，客户端会直接校验本地离线授权码，不再请求 `Netlify`。

## 激活规则

- `Pix Token` 的 `kind` 为 `bootstrap`
- 联网激活成功后返回 `kind=activation` 的离线授权码
- 同一个 `Pix Token` 只允许绑定一台机器
- 同一台机器重复激活会返回已签发的离线授权码，行为是幂等的

## 存储说明

- 在线部署到 `Netlify` 时，优先使用 `@netlify/blobs` 保存激活记录
- 本地直接运行函数时，如果没有 `@netlify/blobs`，会回退到 `netlify-activation/.local-data`

## 注意事项

- 这套方案解决的是“首次联网激活，后续离线可用”
- 它不等于“把源码给开发者后还能完全防删除授权”
- 真正更强的控制权仍然应该通过服务端关键能力来实现
