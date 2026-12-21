# Grot Bot

連接 X，使用 Grok、Claude 或自行填寫的相容接口，自動從公開討論起草並發布原創觀點。

[打開工作台](https://grot-signal-desk-mio.kh-ng-gian-l-2274.chatgpt.site/) · [GitHub Pages 入口](https://yumeminekosan.github.io/grot-bot/)

## 使用

1. 在首頁填接口網址、接口格式、模型 ID 與 API 金鑰。支援 OpenAI 相容的 Chat Completions 和 Anthropic Messages，未填模型時嘗試讀取服務商的模型清單。
2. 按「儲存並前往 X 授權」，選擇你的 X 帳號。首次使用前，站點需要配置一次 X OAuth 2.0 應用。
3. 勾選自動發文並儲存。每小時掃描一次，關閉網頁後仍由背景服務執行。也可以關閉勾選，只收草稿。

以回覆、引用、討論新鮮度挑選候選貼文。自動發文前核對公開回覆中的實際分歧、X 趨勢及帳號近期發帖，熱門討論可以參與篩選。未通過審稿或檢查失敗時保留草稿。每個工作台每 24 小時最多自動發布一則，發布結果不明時暫停該稿重發。藍互關帖的參與者供逐個查看與確認關注。

`/` 和 `/auto` 是簡化設定頁，`/desk` 是討論與草稿箱，`/compose` 可自行寫稿。GitHub Pages 的 `index.html` 自動前往私人後端，OAuth、模型金鑰、掃描與發文均由後端處理。

## X 的首次設定

在 X 開發者控制台建立 OAuth 2.0 應用，允許讀取與發文，回呼網址為工作台顯示的 `/api/x/callback`。可在首頁進階設定輸入 Client ID／Secret，或由部署者設定 `GROT_X_CLIENT_ID` 和 `GROT_X_CLIENT_SECRET`。已配置的應用可沿用，使用者直接授權 X 帳號。

X API 與模型 API 分別使用各自帳號的權限和額度。單純登入 X 或持有模型金鑰，仍需 X 應用授權才能讀取及發文。

## 金鑰

模型接口、模型名稱與金鑰由網頁填寫。金鑰使用服務端 AES-GCM 加密後儲存在資料庫，設定 API 僅回傳是否已保存。更換接口須重填金鑰，避免送到其他服務。請將部署環境的秘密值設定在主機的 Secrets 中。

| 環境變數 | 用途 |
| --- | --- |
| `GROT_ORIGIN` | 工作台的 HTTPS 網址 |
| `GROT_VAULT_KEY` | 加密金鑰，32 個隨機位元組的 Base64 |
| `GROT_JOB_KEY` | 背景掃描驗證金鑰 |
| `GROT_X_CLIENT_ID` | 可選，站點共用 X OAuth 應用 ID |
| `GROT_X_CLIENT_SECRET` | 可選，該應用的 Secret |

既有部署仍相容 `GROT_VIBI_KEY` 與 `GROT_OWNER_EMAIL`。使用者可移除既有模型金鑰或改填其他接口。

背景工作使用 `scripts/run-scan.py`，從標準輸入讀取服務存取憑據，呼叫掃描後再讀回簽到。憑據僅傳給關聯私人站點。未授權或暫停的帳號只完成服務簽到。

## 開發與驗證

使用 Node.js 22.13 或更新版本。

```sh
npm run install:ci
node --test tests/desk.test.mjs
npx tsc --noEmit
npm run build
```

使用既有 Vinext／Cloudflare Worker 與 D1。依序套用 `drizzle/` 的 SQL 遷移，部署時保留既有資料庫、加密金鑰與私人存取設定。測試以模擬服務驗證 OAuth、接口格式、加密儲存、草稿、24 小時發布限制、超時結果不明時的重試處理及評論分頁。
