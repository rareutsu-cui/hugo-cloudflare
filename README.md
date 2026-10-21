# 作品展示場

HugoとPaperModによる、小説・アプリ・技術成果の展示サイトです。現在は紹介用の仮内容を含みます。

## ローカル表示

Hugo 0.154.5 extendedで確認済み。PaperModは互換コミットd3768854d00ad003b0a8dbdba254ce9224377a01に固定しています。

```sh
git submodule update --init --recursive
hugo server --bind 127.0.0.1 --port 1316 --disableFastRender
```

## ビルド

```sh
hugo --panicOnWarning
```

生成先はpublic/です。Cloudflareの公開設定は別途行います。hugo.tomlのbaseURLはローカル確認用のため、公開先決定後に変更します。

画像は生成した紹介用イメージで、実際の作品表紙・アプリ画面ではありません。非公開素材や認証情報をこのリポジトリに含めないでください。
