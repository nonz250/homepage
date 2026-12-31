# homepage

個人サイト [nozomi.bike](https://nozomi.bike) のソースコードと、ブログ記事の原稿を管理するリポジトリです。1 つの原稿から、サイト、Zenn、Qiita の 3 か所に記事を公開できます。

サイトは Nuxt で構築された静的サイトで、コードは `frontend/` ディレクトリにあります。

## ローカルで動かす

Node.js は `frontend/.node-version` に指定されているバージョンを使用します。

```bash
npm --prefix frontend ci
npm --prefix frontend run dev
```

http://localhost:3000 でサイトにアクセスできます。下書きや公開日時前の記事を表示する場合は、`CONTENT_PREVIEW=1` を付与して起動してください。

```bash
CONTENT_PREVIEW=1 npm --prefix frontend run dev
```

## 記事を書く

| ディレクトリ | 役割 | 編集 |
| --- | --- | --- |
| `site-articles/` | 記事の原稿。サイトが直接参照するファイル | **ここのみ編集してください** |
| `articles/` | 原稿から生成される Zenn 用の記事 | 編集禁止（GitHub Actions による生成時に上書きされます） |
| `public/` | 原稿から生成される Qiita 用の記事 | 編集禁止（GitHub Actions による生成時に上書きされます） |

1. `site-articles/<slug>.md` を作成します。サイトの URL は `/articles/<slug>` になります。本文は [Zenn の記法](https://zenn.dev/zenn/articles/markdown-guide)で記述してください。
2. `CONTENT_PREVIEW=1` を付けて起動したサイトで表示を確認し、`published` を `true` に設定します。
3. 原稿と画像のみをコミットし、main への PR を作成します。更新される Qiita の記事一覧が、GitHub Actions の「Test」実行結果ページに表示されます。
4. PR を main にマージします。

マージ後の公開処理は自動的に実行されます。

- サイトは、GitHub Actions の「Deploy homepage」がビルドして本番サーバーにデプロイします。
- Qiita は、「Publish to Qiita」が `public/` を生成して投稿します。
- Zenn は、GitHub 連携を通じて main にコミットされた `articles/` を読み込みます。

「Publish to Qiita」が失敗したときは、やり直す前に [publish-qiita.yml](.github/workflows/publish-qiita.yml) の冒頭にある「失敗したときの直し方」を確認してください。手順を誤ると、Qiita に同じ記事が二重に投稿されます。

### 記事の設定

原稿の先頭（フロントマター）に記述します。

```yaml
---
title: "記事のタイトル"
emoji: "📝"
type: "tech"
topics: ["nuxt", "個人開発"]
published: false
published_at: "2026-01-01 21:00"
updated_at: "2026-02-01 21:00"
archived: false
site: true
zenn: true
zennSlug: "nonz250-example"
qiita: true
qiitaSlug: "nonz250-example"
---
```

| 項目 | 説明 |
| :--- | :--- |
| `title` | 記事のタイトル |
| `emoji` | 絵文字 |
| `type` | `tech` または `idea` |
| `topics` | サイト、Zenn、Qiita のタグ（最大5個）。空白不可。Qiita用は1個以上必須。Zenn用は半角記号不可、1個あたり18文字以内 |
| `published` | `false` の場合は下書きとして扱われる |
| `published_at` | 公開日時。日本時間 |
| `updated_at` | 更新日時。日本時間。記事を修正した際に手動で更新してください。未更新の場合は記述不要 |
| `archived` | `true` にすると、サイトの記事に「アーカイブ」マークを表示。未指定の場合は `false` |
| `site` | サイトに表示するかどうか。`false` にすると、サイトには表示されず Zenn や Qiita のみに公開されます |
| `zenn` | Zenn に公開 |
| `zennSlug` | `zenn` が `true` なら必須。小文字の英数字とハイフンで 12〜50 文字 |
| `qiita` | Qiita に公開 |
| `qiitaSlug` | `qiita` が `true` なら必須。生成されるファイル名になります |

### 公開日時を決める

`published_at` と `updated_at` は、すべての公開先において `"2026-01-01 21:00"` の形式（日本時間）で記述してください。

未来の日時を指定して自動公開されるのは Zenn のみです。サイトと Qiita については、GitHub Actions の画面から以下のワークフローを手動で実行してください。

| 公開先 | 実行するワークフロー | 実行時期 |
| --- | --- | --- |
| サイト | Deploy homepage | 公開日時を過ぎてから |
| Qiita | Publish to Qiita | 公開日時を過ぎてから。他の「Publish to Qiita」が実行中の場合は、終了後 |

### 画像を使う

画像は `images/<記事の名前>/` に配置し、本文では `/images/<記事の名前>/sample.png` のように記述します。ディレクトリとファイルの名前には、半角の英数字、ハイフン、アンダースコアを使用してください。拡張子は小文字の `png`、`jpg`、`jpeg`、`gif`、`webp` のいずれかを使用し、1 枚あたり 3MB 以内にしてください。他のサイトにある画像の URL は使用できません。

原稿を変更せずに画像のみを差し替えた場合は、サイトが自動でデプロイされません。「Deploy homepage」を手動で実行してください。

### 公開した記事を消す、slug を変える

| したいこと | PR ですること | マージした後にすること |
| :--- | :--- | :--- |
| 記事を消す | 原稿と `articles/<zennSlug>.md`、`public/<qiitaSlug>.md` を削除する | Zenn と Qiita の画面で記事を削除する |
| Zenn の slug を変える | 原稿の `zennSlug` を変更し、`articles/<元の slug>.md` を削除する | Zenn の画面で元の記事を削除する |
| Qiita の slug を変える | 原稿の `qiitaSlug` を変更し、`public/<元の slug>.md` を新しい slug の名前に変更する | 特になし |

**注意**
`public/` のファイルには Qiita の記事 ID が含まれています。Qiita の slug を変更する際、ファイルを削除して作り直すと、Qiita に同じ記事が二重に投稿される原因となるため注意してください。

## よく使うコマンド

リポジトリのルートで実行します。`npm --prefix frontend` で始まらないコマンドには、ルートでの `npm ci` が事前に必要です。

| コマンド | 内容 |
| --- | --- |
| `npm --prefix frontend run generate` | サイトをビルドする |
| `npm --prefix frontend run typecheck` | サイトの型を検査する |
| `npm --prefix frontend run test:contract` | サイトのテストを実行する |
| `npm run generate` | Zenn 用と Qiita 用の記事を生成し、内容を確認する |
| `npx zenn preview` | `npm run generate` で生成した記事の Zenn での表示を確認する |
| `npm test` | 記事を生成するスクリプトのテストを実行する |

`npm run generate` は、履歴をすべて取得した clone 環境で実行してください。生成したファイルをコミットする必要はありません。

## Google Analytics の設定

Google Analytics は Google タグマネージャー経由で読み込まれます。`GTM-` で始まるコンテナ ID を、GitHub Actions の secret `NUXT_PUBLIC_GTM_ID` に登録してください。
