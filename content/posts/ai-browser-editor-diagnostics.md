+++
title = "AI-Browser Linux独自版 — AI各タブの送信診断を試作する"
date = 2026-12-20T13:00:00+09:00
draft = false
tags = ["Linux", "AI-Browser", "Tauri", "開発記録"]
description = "各AIの入力欄と送信ボタンを、文章を送らずに調べる診断機能の試作記録。"
+++

## エディターを使っていて

AI-BrowserのLinux独自版では、エディターを画面下部に収納できるようにした。閉じても入力内容は残る。長文やコードをまとめて書き、選択したAIへ送る使い方をしている。

現在の配布版は v2.0.4-linux.2。ログインを確認したのはChatGPT、Claude、Museの3サービス。ほかのAIはログイン未確認だ。普段使わないAIは選択しないため、入力欄や送信ボタンの変化にも気づきにくい。

## 本家の送信処理を確認した

本家と独自版のChatGPT用送信スクリプトは同じ実装だった。入力欄を探し、貼り付けイベントなどで文章を入力し、送信ボタンが有効になるまで最大5秒待つ。

Codex画面で同じ処理が使えるかは未確認。ClaudeやMuseは入力欄や送信ボタンの構造が異なる。既存の送信処理を参考に診断対象へ加えた。

## 各AIの診断を試作

ChatGPT・Claude・Museで診断を試し、エディター内に結果を表示できた。続いてGemini、Grok、Kimi、DeepSeek、Perplexity、Genspark、Naniにも診断を追加した。選択中のタブについて、入力欄と送信ボタンの候補、有効状態をエディター内に表示する。

診断では文章の入力や送信を行わない。未選択のAIを起動することもない。ボタンが無効でも、入力が空なら正常な場合がある。

型検査、画面ビルド、模擬DOMによる診断テスト14件は通過した。GitHub ActionsのUbuntu 24.04でRustテストとdebビルド、チェックサム照合も成功した。追加したサービスの実際のログイン画面での動作は未確認。今回の試作は送信成功までを保証するものではない。

[開発ブランチ](https://github.com/rareutsu-cui/AI-Browser/tree/feature/chatgpt-send-diagnostics)

[Linuxビルド結果](https://github.com/rareutsu-cui/AI-Browser/actions/runs/50587629650)

## Linuxデスクトップで使いたい理由

WindowsやmacOSで使えるAI-Browserを、普段のUbuntu環境でも使いたい。本家のソースを基にLinux向けの独自ビルドを進めている。エディターから文章を送り、必要なAIだけを起動時に読み込む使い方を検証している。

今回は複数のAIで送信診断を開き、入力欄と送信ボタンの検出結果を比較した。

## 未ログイン画面での実機診断

以下は主に未ログイン画面での結果。診断は文章を入力・送信しない。画面上の候補を検出しても、ログインボタンなどを拾っている可能性がある。

| AI | 入力欄 | 送信ボタン |
| --- | --- | --- |
| Gemini | 検出 | 未検出 |
| Grok | 検出 | 検出・有効 |
| Kimi | 検出 | 検出・無効 |
| DeepSeek | 未検出 | 検出・有効 |
| Nani | 検出 | 検出・無効 |
| Perplexity | 検出 | 未検出 |
| Genspark | 検出 | 検出・有効 |

DeepSeekはログイン画面が表示されており、ボタンの誤検出が疑われる。GrokとGensparkの「有効」も送信成功を示すものではない。ログイン後のチャット画面で再確認したい。

### 診断画面

![Geminiの送信診断](/images/ai-browser-diagnostics/gemini.webp)

![Grokの送信診断](/images/ai-browser-diagnostics/grok.webp)

![Kimiの送信診断](/images/ai-browser-diagnostics/kimi.webp)

![DeepSeekの送信診断](/images/ai-browser-diagnostics/deepseek.webp)

![Naniの送信診断](/images/ai-browser-diagnostics/nani.webp)

![Perplexityの送信診断](/images/ai-browser-diagnostics/perplexity.webp)

![Gensparkの送信診断](/images/ai-browser-diagnostics/genspark.webp)

## AIの選択後は再起動する

初期実装を修正し、起動時には設定で選択済みのAIだけを読み込むようにした。設定でAIを追加・変更した場合は、AI-Browserを完全に終了してから再起動する。タブが表示されても、再起動前はそのAIのWebViewがまだ生成されていない場合がある。再起動後に対象タブを開き、ログインしてから「送信診断」を実行する。

ログ保存版を使う場合は、ログ保存対応のdebをインストールしてから再起動する。診断ログは未検出や処理失敗が起きた際に作られるため、ファイルがないことだけでは故障と判断できない。Linuxの標準保存先は `~/.local/share/com.aibrowser.app/diagnostics/send-diagnostics.jsonl`。XDG_DATA_HOMEを変更している場合は保存先が異なる。

## ログインとデバッグの前提

今後のデバッグでは、対象サービスにログインした状態で入力欄と送信ボタンを確認したい。メールアドレスとパスワードによるログインを希望する。サービスがその方式を提供している場合に利用し、外部認証が必要なサービスは個別に確認する。

認証情報は利用者が各サービスのログイン画面で入力する。診断ログにはメールアドレスやパスワード、入力した文章を残さない方針にしたい。

## 「未検出」が出たら

入力欄や送信ボタンが「未検出」と表示された場合は、その場でデバッグを始めたい。サービス名、画面の種類、ログイン状態、入力欄が空かどうか、診断結果を確認し、画面構造と送信スクリプトの指定を照合する。

空欄では送信ボタンがまだ表示されない場合もある。通常チャットとCodexのように画面が異なる場合は、それぞれで確認する。スクリーンショットには会話やアカウント情報が写ることがあるため、共有時は伏せる。

入力欄か送信ボタンが未検出の場合、または診断処理に失敗した場合は、アプリデータの `diagnostics/send-diagnostics.jsonl` に日時、サービス名、検出状態、処理結果を自動記録する。ログは約1 MiBで世代交代する。メールアドレス、パスワード、会話本文、URLは記録しない。\n\nログ保存版はLinuxビルドとテストを通過した。各AIの実画面でのログ保存はこれから確認する。

[ログ保存版のLinuxビルド結果](https://github.com/rareutsu-cui/AI-Browser/actions/runs/50588322361)\n\n## 今回の区切り

今回はエディターの診断機能の試作とLinuxビルドまでを記録しておく。未ログイン画面での診断結果を実機で確認した。追加サービスのログイン後の検出と実際の送信は、引き続き確認が必要だ。通常チャットとCodexの入力欄の比較、ほかのAIのログイン確認は次回に回す。

新しい配布版の番号と公開時期は、実機での検証後に決める。
