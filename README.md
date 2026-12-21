# 讀書貓 · Reading Cat

**唯一入口：** https://elaine-lam.github.io/orange_learning_cat/

所有用戶都經 `index.html` 登入，登入後以新 Supabase 專案確認 `owner`／`member` 權限。
管理員可於主介面開啟「我的原有題庫 · 599 題」；呢個係內部 `legacy.html` 功能頁，**不是另一個對外登入入口**。舊連結 `beta.html` 會自動返回首頁。

## 結構

```text
orange_learning_cat/
├── index.html                   # 唯一公開入口：精簡 HTML 骨架
├── legacy.html                  # 管理員內部：原有 599 題、既有紀錄
├── beta.html                    # 舊連結轉址至首頁
├── manifest.webmanifest        # PWA 設定／安裝主畫面
├── sw.js                       # Service Worker：離線靜態資源
├── assets/
│   ├── css/
│   │   ├── app.css             # 主要畫面設計
│   │   └── legacy.css          # 原有私人練習畫面
│   └── js/
│       ├── app.js              # 自動編譯的前端主程式（請勿直接編輯）
│       ├── legacy-auth.js      # 管理員專用舊同步驗證
│       └── legacy.js           # 原有 599 題練習／IndexedDB／同步
├── src/app/
│   ├── 01-state.js             # 狀態、分類及資料結構
│   ├── 02-auth.js              # Supabase 登入及權限
│   ├── 03-sync.js              # 按帳戶隔離的同步／離線資料
│   ├── 04-ui.js                # 通用畫面及元件
│   ├── 05-practice.js          # 練習及推薦次序
│   ├── 06-diagnostic.js        # N5～N1 初步程度診斷
│   ├── 07-banks.js             # 私人／共用題庫管理
│   ├── 08-progress-settings.js # 進度、管理員邀請、設定
│   └── 09-startup.js           # 事件綁定、啟動
├── scripts/build.mjs          # 組合 src/app 成 assets/js/app.js
├── supabase/                   # 新 Supabase 架構及 SQL migration
├── package.json               # npm build/check（無外部依賴）
├── icon-192.png               # 主畫面及 PWA icon
├── icon-512.png
└── apple-touch-icon.png
```

## 開發方式

1. 要修改 UI，編輯 `index.html`（結構）或 `assets/css/app.css`（外觀）。
2. 要修改練習、登入、程度、題庫，直接編輯 `src/app/` 對應嘅檔案。
3. 發佈 JS 修改之前，執行 `npm run build`，再執行 `npm run check`；提交 `src/app/` 及重新生成嘅 `assets/js/app.js`。
4. 更新靜態檔案時，同步提高 `sw.js` cache version，避免 iPhone 繼續顯示舊版。
5. 使用者只需書籤／加入主畫面一次：`https://elaine-lam.github.io/orange_learning_cat/`。

## 資料保留與權限

- v7 多用戶資料：Supabase Auth 登入、Owner／Member 角色、私人／共用題庫、會員獨立作答紀錄、每日目標及 30 題程度診斷，由 `nihongo_private` 安全 RPC 控制。
- 原有 v6 的 599 題及匯入的 69 次既有紀錄保留於 Owner 專用題庫／學習紀錄；另外 3 題自訂題目及 8 筆學習筆記亦已獨立保留。**不會公開或加入共用題庫**。
- `legacy.html` 只是登入後管理員專用嘅內部學習頁，直接猜到網址亦必須通過獨立 Supabase owner 授權。
- 新版手機端按 user_id 分開儲存；唔建議兩個人共用同一部裝置。
- `src/app/` 的 N5～N1 是**初步學習估計**，並非 JLPT 官方成績；未評估聽力／口語。
- 靜態程式只使用 Supabase publishable key；**切勿將 secret/service_role、密碼或私有題庫提交 GitHub**。
- 取消分享未能抹除別人之前已下載到裝置快取嘅題目。

## 發佈檢查

- 用 owner 登入首頁 → 主練習 → 點「我的原有題庫」→ 舊進度存在 → 返回首頁。
- 用 member 登入同一首頁 → 不顯示原有題庫入口 → 私人題庫不可被他人讀取。
- 題目新增、程度診斷、離線答題及重連同步仍可運作。
- 舊 `beta.html` 書籤會轉址到唯一首頁；主畫面 icon、PWA manifest 不變。
