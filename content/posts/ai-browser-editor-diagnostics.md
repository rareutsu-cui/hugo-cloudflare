+++
title = "AI-Browser Linux独自版 — ChatGPT・Claude・Museの送信診断を試作する"
date = 2026-12-20T13:00:00+09:00
draft = false
tags = ["Linux", "AI-Browser", "Tauri", "開発記録"]
description = "ChatGPT・Claude・Museの入力欄と送信ボタンを、文章を送らずに調べる診断機能の試作記録。"
+++

## エディターを使っていて

AI-BrowserのLinux独自版では、エディターを画面下部に収納できるようにした。閉じても入力内容は残る。長文やコードをまとめて書き、選択したAIへ送る使い方をしている。

現在の配布版は v2.0.4-linux.2。普段使わないAIは選択しないため、入力欄や送信ボタンの変化に気づきにくい。

## 本家の送信処理を確認した

本家と独自版のChatGPT用送信スクリプトは同じ実装だった。入力欄を探し、貼り付けイベントなどで文章を入力し、送信ボタンが有効になるまで最大5秒待つ。

Codex画面で同じ処理が使えるかは未確認。ClaudeやMuseは入力欄や送信ボタンの構造が異なる。既存の送信処理を参考に診断対象へ加えた。

## ChatGPT・Claude・Museの診断を試作

開発ブランチに、ChatGPT・Claude・Museの各タブを選択したときに使える診断ボタンを追加した。入力欄と送信ボタンの検出結果、ボタンの有効状態をダイアログに表示する。

診断では文章の入力や送信を行わない。未選択のAIを起動することもない。ボタンが無効でも、入力が空なら正常な場合がある。

型検査、画面ビルド、模擬DOMによる診断テスト5件は通過した。GitHub ActionsのUbuntu 24.04でRustテストとdebビルド、チェックサム照合も成功した。Linux実機のWebViewでの動作は未確認。今回の試作は送信成功までを保証するものではない。

[開発ブランチ](https://github.com/rareutsu-cui/AI-Browser/tree/feature/chatgpt-send-diagnostics)

[Linuxビルド結果](https://github.com/rareutsu-cui/AI-Browser/actions/runs/50582779863)

## 次に確認すること

Linux実機で診断結果が表示されるかを確かめ、通常チャットとCodexの入力欄を比較したい。ClaudeとMuseも実際の画面で診断結果を確認したい。新しい配布版の番号と公開時期は、検証後に決める。
