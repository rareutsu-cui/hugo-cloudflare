# 作品展示場

既存のHugo・PaperModサイトを使い、小説・アプリ・Linuxの制作成果を紹介します。
本体は `master`、NeXT-Cinnamon専用サイトは `next-cinnamon-site` で別運用です。

## 更新と自動公開

1. GitHubの `master` でMarkdownや画像を更新します。
2. 接続済みのCloudflare **Workers Builds: hugo-cloudflare** がビルドします。
3. `wrangler.toml` のビルド設定でHugoを実行し、`public/` をWorkers Static Assetsへ公開します。

PCで生成してアップロードする必要はありません。現行の公開経路はPagesではなくWorkers Buildsです。
Cloudflareのビルド結果はGitHubコミットのChecksでも確認できます。
NeXT-Cinnamon Pagesの別ブランチ向けチェックは、本体Workerの結果と区別してください。

## 編集する場所

- `content/_index.md`: トップの紹介文
- `content/exhibits/*.md`: 展示紹介。`weight` で順序、`externalURL` で専用サイトへのリンクを指定
- `content/posts/*.md`: 制作記録
- `static/images/`: 掲載画像
- `layouts/index.html`: 既存PaperModの共通ヘッダー・フッターを使う展示トップ
- `assets/css/extended/exhibition.css`: 濃いグレーと青を使う追加CSS

アルベローネの非公開原稿・設定資料はこのリポジトリへ取り込みません。
紹介用に生成した画像は、実際の作品表紙・アプリ画面ではないことを明記します。

## ローカル確認（任意）

Hugo 0.154.5 extended、PaperMod互換コミット `d3768854d00ad003b0a8dbdba254ce9224377a01` で確認します。

```sh
git submodule update --init --recursive
hugo server --bind 127.0.0.1 --port 1316 --disableFastRender
```

Cloudflareでの実行相当:

```sh
sh scripts/build.sh
```

公開先と正規URLは https://hugo-cloudflare.rareutsu.workers.dev/ です。独自ドメインへ変更するときは `hugo.toml` のbaseURLも更新してください。

## Cloudflareの既存設定

- リポジトリ: `rareutsu-cui/hugo-cloudflare`
- 本番ブランチ: `master`
- ルート: リポジトリ直下
- 配置コマンド: 既存の `wrangler deploy` 経路を使用
- 公開対象: `public/`（`wrangler.toml` で指定）

新規にPagesを作成する作業は不要です。テーマの取得とHugo生成は `scripts/build.sh` が行います。
