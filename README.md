# 💬 加密聊天室

> 一个带小游戏的实时加密聊天应用，支持文字聊天、石头剪刀布、掷骰子、猜数字、井字棋。
> WeChat + iOS 26 设计风格，支持深色/浅色模式。

---

## 🚀 快速开始

### 1. 创建 Firebase 项目

1. 打开 [Firebase 控制台](https://console.firebase.google.com)
2. 点击 **"创建项目"**（不需要启用 Google Analytics）
3. 项目创建后，点击 **"添加应用"** → **"Web"**（`</>` 图标）
4. **复制** 显示的配置对象（含 `apiKey`, `authDomain` 等）

### 2. 配置项目

1. 打开 `chat-app/js/config.js`
2. 将 `firebaseConfig` 替换为你自己的配置（刚才复制的内容）

### 3. 开启 Firebase 服务

#### Authentication（用户认证）
- 在左侧菜单进入 **Authentication** → **登录方式**
- 开启 **"邮箱/密码"** 登录方式（Email/Password）
- 点击保存

#### Firestore Database（数据库）
- 在左侧菜单进入 **Firestore Database**
- 点击 **"创建数据库"**
- 选择 **"以测试模式开始"**（或者使用下面的安全规则）
- 选择服务器位置（选离你最近的，比如 `asia-east2` 或 `asia-southeast1`）

> **安全规则（建议部署后更新）**
> 进入 Firestore → 规则标签，粘贴以下内容：
>
> ```
> rules_version = '2';
> service cloud.firestore {
>   match /databases/{database}/documents {
>     match /{document=**} {
>       allow read, write: if request.auth != null;
>     }
>   }
> }
> ```

### 4. 部署

**方式一：GitHub Pages（推荐）**

1. 在 GitHub 创建仓库，例如 `chat-app`
2. 将 `chat-app/` 文件夹里的所有文件上传到仓库
3. 进入仓库 Settings → Pages
4. 选择 `main` 分支，`/` 根目录
5. 等待几分钟，你的网站就会出现在 `https://你的用户名.github.io/chat-app/`

**方式二：本地运行**

直接用浏览器打开 `chat-app/index.html` 即可（双人使用时需要一个部署到网上）

---

## ✨ 功能说明

### 用户系统
- 注册：输入邮箱、密码（至少6位）、昵称
- 登录：输入邮箱和密码
- 无需邮箱验证，注册即用

### 聊天房间
- **创建房间**：自动生成6位数字密码，好友输入相同密码即可加入
- **加入房间**：输入对方分享的6位密码
- **5分钟有效期**：创建后5分钟内无人加入则自动过期
- 最多2人一个房间

### 小游戏
| 游戏 | 说明 |
|------|------|
| 石头剪刀布 | 双方同时选择，自动判定胜负 |
| 掷骰子 | 双方各掷一次，点数大者胜 |
| 猜数字 | 一方设置数字（1-100），另一方猜，系统提示大小 |
| 井字棋 | 经典3x3棋盘，轮流下子 |

### 界面
- 深色/浅色模式：随时切换，自动保存
- 头像选择：20个 Emoji 头像可选
- 移动端优化：适配 iOS 安全区域，沉浸式体验

---

## 技术栈

- 前端：纯 HTML + CSS + JavaScript（无需构建工具）
- 后端：Firebase（Auth + Firestore）
- 实时通信：Firestore 实时监听（onSnapshot）
- 部署：GitHub Pages（免费）

---

## 文件结构

```
chat-app/
  index.html         主页面（所有视图）
  css/style.css      样式文件（主题、动画、布局）
  js/config.js       Firebase 配置（需要你自己填写）
  js/auth.js         登录注册
  js/room.js         房间管理
  js/chat.js         消息发送与显示
  js/games.js        四个小游戏
  js/app.js          主控制器（导航、设置、事件）
  README.md          本文件
```

---

## 常见问题

**问：为什么我注册不了？**
答：检查 config.js 是否填写正确，以及 Firebase Authentication 是否开启了邮箱/密码登录方式。

**问：朋友看不到我创建的房间？**
答：确保你们都使用同一个 Firebase 项目，并且双方都部署到了网上（不能同时用 file:// 本地打开）。

**问：密码输对了但加入不了房间？**
答：房间只有5分钟有效期，超时需要重新创建。另外房间只能容纳2人。

**问：数据安全吗？**
答：通信使用 HTTPS 加密传输。Firestore 数据库有访问控制规则。

---

## License

MIT - 随意使用和修改
