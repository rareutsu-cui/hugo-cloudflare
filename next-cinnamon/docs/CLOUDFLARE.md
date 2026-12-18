# Cloudflare Pagesへの配置

GitHub管理: `rareutsu-cui/hugo-cloudflare` の専用ブランチ `next-cinnamon-site`。
このブランチの`next-cinnamon/`が専用サイトのソースです。既存のmasterブランチとは分けて運用します。

1. このディレクトリをGitHubの専用リポジトリへ追加します。
2. CloudflareのWorkers & PagesからPagesを作成し、そのGitHubリポジトリを接続します。
3. Framework preset: None、Production branch: next-cinnamon-site。
4. Root directory: `next-cinnamon`、Build command: `python3 build.py`、Build output directory: `site`。
5. 初回デプロイ後、実際に発行されたURLで紹介・ZIP・SHA256・手順を確認します。

`build.py`は第三者依存なしで配布ZIPとチェックサムを作ります。
公開URLはデプロイ完了まで確定しません。

Cloudflare公式資料:
https://developers.cloudflare.com/pages/framework-guides/deploy-anything/
https://developers.cloudflare.com/pages/get-started/git-integration/
