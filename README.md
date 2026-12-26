# 讀書貓 · Reading Cat

**唯一入口：** https://elaine-lam.github.io/orange_learning_cat/

所有用戶都經 `index.html` 登入，登入後以新 Supabase 專案確認 `owner`／`member` 權限。
v7.6.2 起主介面移除舊版練習入口。所有學習使用現行題庫；舊 `legacy.html` 檔案僅保留作相容及回退，不再於主介面連結。舊連結 `beta.html` 會自動返回首頁。

## 功能

- 題庫顯示數量以裝置已同步題目數為準；原有題庫名稱中的歷史 599 不再用作顯示數字。尚未下載顯示待同步；離線顯示最後下載數量。

- **練習**：混合／分類／詞彙字卡／到期重溫／答錯重做；5、10、20、50、自訂或無限題數；可暫停及繼續。
- **作答**：自行輸入（詞彙自動核對，唔識可出提示選項）、選擇題、字卡、造句自評；支援日語朗讀。
- **待評估**：造句比較答案後可以揀「唔確定，交畀 AI 分析」，原句及當時參考答案經原有離線同步排隊；「進度」顯示待評估及批改回饋。未批改唔計入正確率或錯題，毋須付費 AI API。批改由用戶另行要求 ChatGPT 分析資料庫時進行，唔係即時自動批改。伺服器已評估結果只能由受權資料庫操作寫入，備份匯入不會重新建立 AI 評分。
- **錯題**：間隔重溫（答啱後 1／3／7／14／30 日），按題庫列出錯題及到期題目。
- **題庫**：搜尋及分頁瀏覽（每頁題數可選）、私人／共用題庫、批量加題（可附解說及錯誤選項）、修改自己題庫嘅題目。
- **同步**：有快取就即刻開啟，網絡差都用得；題目每 1 小時最多自動重新下載一次，「立即同步」會即時重新下載。
- **程度及進度**：30 題診斷、分類掌握情況、每日紀錄、JSON 匯出／匯入。

## 結構

原生 ES modules，冇 build step、冇第三方依賴。GitHub Pages 直接提供 `src/`。

```text
orange_learning_cat/
├── index.html            # 唯一公開入口
├── legacy.html           # 管理員內部：v6 原有版本（assets/js/legacy*.js）
├── beta.html             # 舊連結轉址至首頁
├── sw.js                 # Service Worker：離線靜態資源
├── assets/css/           # app.css（主畫面）、legacy.css
├── src/
│   ├── main.js           # 入口
│   ├── app.js            # 組裝：註冊畫面、全域事件、還原登入
│   ├── config.js         # 常數及 Supabase 公開設定
│   ├── domain/           # 純邏輯（可單元測試）：題目、重溫排程、答案核對、練習流程、匯入
│   ├── core/             # 狀態及快取、Supabase、同步、練習生命週期、路由
│   ├── ui/               # DOM 工具、共用元件、頁首、朗讀
│   └── views/            # 每個畫面一個檔案
├── tests/                # node --test
├── scripts/serve.mjs     # 本機開發伺服器
└── supabase/             # 資料庫架構及 SQL migrations
```

依賴方向：`views → core → domain`，`ui` 提供畫面工具。`domain/` 只可以 import `config.js` 同其他 domain 檔案（有測試把關）。

## 開發方式

1. `npm start`，開 `http://127.0.0.1:8080/`（ES modules 唔可以直接用 `file://` 開）。
2. 邏輯改 `src/domain/`，畫面改 `src/views/`，外觀改 `assets/css/app.css`。
3. 提交前執行 `npm run check`（語法檢查及測試）。
4. 新增或改名 `src/` 檔案要更新 `sw.js` 嘅 `ASSETS`（有測試把關）；任何靜態檔案更新都要提高 cache version。v7.6.3 起已知頁面及靜態資源由同一版 cache 提供，避免新版 HTML 配舊 JS；主頁保留不可見、無連結的舊 DOM 相容佔位，切勿移除而令仍使用舊快取的裝置出錯。更新不會清除 localStorage 或未同步作答。
5. 使用者只需書籤／加入主畫面一次：`https://elaine-lam.github.io/orange_learning_cat/`。

## 資料庫更新

`supabase/migrations/202612210002_v6_feature_parity.sql` 已於 2026-12-22 喺正式專案執行，補回原有題庫嘅選項、解說及 v6 分類。詳情見 [supabase/README.md](supabase/README.md)。

## 資料保留與權限

- v7 多用戶資料：Supabase Auth 登入、Owner／Member 角色、私人／共用題庫、會員獨立作答紀錄、每日目標及 30 題程度診斷，由 `nihongo_private` 安全 RPC 控制。
- 原有 v6 的 599 題及匯入的 69 次既有紀錄保留於 Owner 專用題庫／學習紀錄；另外 3 題自訂題目及 8 筆學習筆記亦已獨立保留。**不會公開或加入共用題庫**。
- 歷史 `legacy.html` 不再有主介面入口；直接存取仍須通過獨立 Supabase owner 授權。
- 新版手機端按 user_id 分開儲存；唔建議兩個人共用同一部裝置。
- App 內的 N5～N1 是**初步學習估計**，並非 JLPT 官方成績；未評估聽力／口語。
- 靜態程式只使用 Supabase publishable key；**切勿將 secret/service_role、密碼或私有題庫提交 GitHub**。
- 取消分享未能抹除別人之前已下載到裝置快取嘅題目。

## 發佈檢查

- 用 owner 登入首頁 → 主練習及題庫正常、現行私人題目與紀錄存在、頁首無舊版入口。
- 用 member 登入同一首頁 → 頁首無舊版入口 → 管理員私人題庫不可被他人讀取。
- 題目新增、程度診斷、離線答題及重連同步仍可運作。
- 選擇題、字卡、錯題重溫、暫停／繼續、匯入 v6 備份都正常。
- 舊 `beta.html` 書籤會轉址到唯一首頁；主畫面 icon、PWA manifest 不變。
