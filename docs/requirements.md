# ASP (Affiliate Service Provider) システム 要件定義書

## 1. システム概要

独自のアフィリエイト・サービス・プロバイダー(ASP)システム。
広告主(案件元)がアフィリエイト案件を登録し、アフィリエイターがトラッキングURL経由で
成果を計測・報酬を自動計算するWebアプリケーション。

## 2. ユーザーロール

| ロール | 説明 |
|--------|------|
| Admin | システム管理者。全機能にアクセス可能 |
| Advertiser (広告主/案件元) | 案件の登録・報酬率設定・成果確認 |
| Affiliate (アフィリエイター) | トラッキングURL取得・成果確認・報酬確認 |

## 3. 機能要件

### 3.1 認証・ユーザー管理
- ユーザー登録 (メール + パスワード)
- ログイン / ログアウト (JWT認証)
- ロールベースアクセス制御

### 3.2 案件管理 (Campaign Management)
- 案件の作成・編集・削除 (Advertiser/Admin)
- 案件名、説明、遷移先URL、報酬タイプ(成果報酬率 or 固定額)を設定
- 案件のステータス管理 (active / paused / closed)
- 報酬率(%)または固定報酬額の設定

### 3.3 アフィリエイトリンク発行 (URL Generation)
- アフィリエイターが案件を選択し、専用トラッキングURLを発行
- 一意のトラッキングコード付与
- カスタムサブIDパラメータ対応 (流入経路識別用)

### 3.4 トラッキング・流入経路測定
- クリック計測 (トラッキングURL経由)
  - IP、User-Agent、Referer、タイムスタンプ記録
  - サブIDによる流入経路識別
- コンバージョン計測 (ポストバックURL方式)
  - 成果金額の受け取り
  - 重複排除
- リアルタイムクリック/CV数表示

### 3.5 報酬自動計算 (Commission Calculation)
- 案件設定に基づく自動計算
  - 成果報酬率(%)× 成果金額
  - 固定額報酬
- 月次集計
- ステータス管理 (pending → approved → paid)

### 3.6 レポート・ダッシュボード
- クリック数、CV数、CVR、報酬額のサマリー
- 日別・月別レポート
- 案件別・アフィリエイター別集計
- CSV出力

## 4. 非機能要件

| 項目 | 要件 |
|------|------|
| 技術スタック | Node.js + Express / SQLite / Vanilla JS |
| 認証方式 | JWT (JSON Web Token) |
| デプロイ | シングルサーバー想定 |
| ブラウザ対応 | モダンブラウザ (Chrome, Firefox, Safari, Edge) |

## 5. データモデル

### users
- id, email, password_hash, name, role, created_at

### campaigns
- id, advertiser_id, name, description, url, commission_type (percentage/fixed), commission_value, status, created_at

### affiliate_links
- id, campaign_id, affiliate_id, tracking_code, sub_id, created_at

### clicks
- id, affiliate_link_id, ip_address, user_agent, referer, sub_id, created_at

### conversions
- id, affiliate_link_id, click_id, revenue, commission, status, transaction_id, created_at

## 6. API エンドポイント設計

### 認証
- POST /api/auth/register
- POST /api/auth/login

### 案件
- GET /api/campaigns
- POST /api/campaigns
- PUT /api/campaigns/:id
- DELETE /api/campaigns/:id

### アフィリエイトリンク
- GET /api/links
- POST /api/links
- GET /api/links/:id/stats

### トラッキング
- GET /t/:trackingCode (クリックトラッキング + リダイレクト)
- POST /api/tracking/conversion (ポストバックURL)

### レポート
- GET /api/reports/summary
- GET /api/reports/daily
- GET /api/reports/export
