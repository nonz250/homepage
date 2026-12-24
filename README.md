# homepage

個人サイト ([nozomi.bike](https://nozomi.bike)) と Zenn を兼ねるリポジトリ。

## 記事の編集フロー

`site-articles/*.md` と `images/` だけをコミットする。Zenn 用の `articles/` と
Qiita 用の `public/` は、main にマージしたあと GitHub Actions が生成し、Qiita への
投稿と main へのコミットまで行う。

1. `site-articles/<slug>.md` を編集する。画像は `images/` に置き、
   `/images/<path>.png` の形で参照する
2. PR を作る。更新される Qiita の記事の一覧が、`test.yml` の実行結果のページに出る
3. main にマージする

生成される内容を確かめたいときだけ、ローカルでリポジトリ root の
`npm run generate` を実行する。差分はコミットしなくてよい。画像を過去のコミットと
比べるため、履歴をすべて取得した clone で実行する。

### 原稿を消すときと slug を変えるとき

generator は、使わなくなった slug のファイルを消さない。原稿を変える PR で、生成済みの
ファイルも次のように変える。

- 原稿を消すときは、`articles/<zennSlug>.md` と `public/<qiitaSlug>.md` も消す。
  `public/` に残すと、投稿前の検査で失敗する。Zenn と Qiita の記事は残るので、
  それぞれのサイトで消す
- `qiitaSlug` を変えるときは、`public/<元の slug>.md` を消さず、`git mv` で新しい
  slug の名前に変える。消すと記事 ID が失われ、Qiita に二重に投稿される。
  どちらの場合も、PR に出る一覧には「新規」と「削除」が並ぶ。新しい名前のファイルに
  `id` が残っていれば、新しい記事としては投稿されない。原稿の中身も変えたときは、
  元の記事が更新される
- `zennSlug` を変えるときは、`articles/<元の slug>.md` を消す。Zenn は slug で記事を
  区別するため、新しい slug の記事は別の記事になる。元の記事は Zenn の
  ダッシュボードで消す

### Qiita の記事が更新される条件

原稿も画像も変えていない記事は、生成しても `public/` が変わらず、Qiita でも
更新されない。そのために、generator は `public/` にある次の値を引き継ぐ。

- 画像 URL の commit SHA。Qiita 側の画像は
  `https://raw.githubusercontent.com/<owner>/<repo>/<sha>/...` の永続 URL で参照する。
  `<sha>` は、画像の中身が変わったときと、新しい画像のときだけ最新のコミットに変わる
- タグの表記と順序。原稿とは大文字・小文字か順序だけが違うときに引き継ぐ
- `organization_url_name`

### Workflow の役割

| Workflow | 役割 | 起動条件 (paths) |
| --- | --- | --- |
| `.github/workflows/publish-qiita.yml` | 生成と検査 → qiita-cli publish → `articles/` `public/` の auto-commit | `site-articles/**`, `images/**`, `scripts/**`, `package*.json` 等 |
| `.github/workflows/deploy.yml` | Nuxt SSG (`nuxt generate`) → rsync で本番 nginx に配布 | `frontend/**`, `site-articles/**`, `scripts/**` 等 |
| `.github/workflows/test.yml` | typecheck / contract / サイトのビルド / 記事の生成のテスト | `frontend/**`, `scripts/**`, `site-articles/**`, `images/**`, `package*.json` 等 |

`publish-qiita.yml` の auto-commit ジョブは、Deploy key (`AUTO_COMMIT_DEPLOY_KEY`、
main の branch ruleset を bypass するために登録) 経由の SSH で push する。この push で
workflow がもう一度実行されないように、どの workflow の起動条件にも `articles/**` と
`public/**` を入れない。

## Qiita 連携

Qiita 側の記事は `public/*.md` として generator (`scripts/generate.ts`) が
`site-articles/*.md` から派生生成する。生成は `publish-qiita.yml` が行う。
`public/*.md` を手で編集してはいけない (generator 実行時に上書き破棄される)。

### `qiita.config.json` の意味論

| キー | 値 | 意図 |
| --- | --- | --- |
| `includePrivate` | `false` | Qiita 側で `private: true` (Qiita 公開範囲の**限定共有**) になった記事を qiita-cli の publish/pull 対象から除外する |
| `host` / `port` | `localhost` / `8888` | qiita-cli のローカル preview サーバ設定 |

> **重要**: `includePrivate: false` は **Qiita 側 `private` フラグのみを
> 除外**する。本リポジトリの `site-articles/` 側で `published: false`
> (Zenn の下書き) にしていても、Qiita 側では `private` とは別概念のため
> generator/qiita-cli の対象判定に影響しない。下書き漏洩防止は generator
> 本体 (`published !== true` を reject) と `npm run assert:*` の多層防御で
> 担保している。

### Qiita sync はローカル開発者のみ

- CI では `qiita pull` / `qiita sync` 相当の **取得系コマンドは実行しない**
  (publish-qiita.yml は publish 系のみ)
- 必要があればローカル開発者が手動で実行する
- 実行前に `.gitignore` が以下を無視していることを必ず確認する
  - `public/.remote/` (qiita-cli のサーバ側キャッシュ)
  - `/public/<記事 ID>.md` (Qiita から pull された、16 進 20 桁の名前のファイル)
  - ただし `!public/.allowlist` は tracked で残す (allowlist マニフェスト)
- `public/*.md` は generator 出力のみが git 管理下に入る前提で、CI は
  `npm run assert:public-allowlist` で basename のホワイトリスト外を
  `exit 1` で reject する

### CI で実行される fail-closed アサーション

`scripts/` 配下に並んでいる shell/node スクリプト群で、publish 前に多層
防御をかけている (いずれか 1 つでも fail したらビルド全体を止める):

| スクリプト | 役割 |
| --- | --- |
| `assert-frontmatter-size.sh` | `site-articles/*.md` のバイト上限 (256 KiB) |
| `verify-generated-frontmatter.js` | 生成物 `articles/` `public/` の frontmatter 再 parse |
| `grep-forbidden-patterns.sh public` | Qiita 側で Zenn 独自記法が消え残りしていないか |
| `assert-public-allowlist.sh` | `public/*.md` basename が allowlist 内 |
| `assert-no-qiita-leaked-drafts.sh` | `public/*.md` frontmatter に `private: true` が無い |
| `assert-no-drafts.sh` | Nuxt `generate` 成果物に `published !== true` の slug/MARKER が残らない |
| `assert-no-external-images.sh` | 成果物に外部画像 URL が残らない |

## 記事の書き分け (v4 単一原典モデル)

記事の原典は `site-articles/*.md` の **1 箇所のみ**。配信先は frontmatter の
`site` / `zenn` / `qiita` 真偽フラグで制御し、`articles/` と `public/` は
generator (`scripts/generate.ts`) が派生生成する成果物である (Zenn Connect と
`qiita-cli` の仕様上、物理ファイル配置が必須なので git 追跡する)。

### 配信フラグ

| フラグ | デフォルト | 効果 |
| --- | --- | --- |
| `site` | `true` | 本サイト (`nozomi.bike`) に公開 |
| `zenn` | `false` | Zenn Connect 向けに `articles/<zennSlug>.md` を生成 |
| `qiita` | `false` | Qiita 向けに `public/<qiitaSlug>.md` を生成 |

- `site` / `zenn` / `qiita` のいずれも `true` でない記事は受理されない
  (配信先なしの記事は定義不可)。
- `zenn: true` のとき `zennSlug` (Zenn の slug 形式) が必須。
- `qiita: true` のとき `qiitaSlug` (Qiita の basename) が必須。
- `published: false` の記事はいずれの配信先にも出力されない (下書き)。
- 型は `zod.strict()` + `z.boolean()` で fail-closed。`"true"` のような
  truthy 文字列は **reject される**。

### 各ディレクトリの役割

| パス | 役割 | 手動編集 |
| --- | --- | --- |
| `site-articles/*.md` | 唯一の原典 | **ここだけ編集する** |
| `articles/*.md` | Zenn Connect が読む派生物 | 禁止 (generator が上書き) |
| `public/*.md` | qiita-cli が読む派生物 | 禁止 (generator が上書き) |

- 原典のファイル名 (拡張子なし) はサイト側 URL (`/articles/[slug]`) の
  slug として使われる。Zenn / Qiita 側の basename は `zennSlug` /
  `qiitaSlug` で独立に指定する (Zenn は過去に公開した slug を保持できる)。
- `zennSlug` 同士 / `qiitaSlug` 同士で衝突すると **ビルドが失敗する**。

## サポートしている Zenn 記法 (Phase 2 時点)

本サイトが対応している Zenn 互換記法。記事内で以下の記法を使うと、Zenn と
本サイトの双方で同じように描画される。

| 記法 | 例 | 挙動 |
| --- | --- | --- |
| `:::message` | `:::message\n本文\n:::` | 情報メッセージとして表示 (info レベル) |
| `:::message alert` | `:::message alert\n本文\n:::` | 警告メッセージとして表示 (alert レベル) |
| `:::details <title>` | `:::details クリックして開く\n本文\n:::` | 折りたたみブロック |
| `@[youtube](id)` | `@[youtube](dQw4w9WgXcQ)` | YouTube 動画埋め込み (nocookie ドメイン) |
| `@[codepen](url)` | `@[codepen](https://codepen.io/user/pen/abc123)` | CodePen 埋め込み |
| `@[codesandbox](id-or-share-url)` | `@[codesandbox](https://codesandbox.io/s/mysbx)` | CodeSandbox 埋め込み |
| `@[stackblitz](url)` | `@[stackblitz](https://stackblitz.com/edit/foo)` | StackBlitz 埋め込み |
| `$...$` (インライン数式) | `$E=mc^2$` | KaTeX でレンダリング |
| `$$...$$` (ブロック数式) | `$$\na + b\n$$` | KaTeX でレンダリング (ブロック) |

### 未対応 (Phase 3 で対応予定)

以下の記法を含む記事は **ビルドが失敗する**。Phase 3 対応までは使わないこと。

- `@[card](url)`: ページリンクカード
- `@[tweet](url)`: X/Twitter 埋め込み
- `@[gist](url)`: GitHub Gist 埋め込み
- `@[mermaid]` / ` ```mermaid ` フェンス: Mermaid 図
- `:::warning` / `:::tip` / `:::info` など、`message` / `details` 以外のコンテナ

コードブロックのファイル名指定 (` ```ts:index.ts `) はビルドこそ通るが、
`ts:index.ts` 全体が言語名と解釈されてシンタックスハイライトが効かない。
本サイトではファイル名を表示する仕組みもないため、言語名だけを書くこと。

## タグ別一覧ページ

記事 frontmatter の `topics` ごとに `/articles/tags/[tag]` でタグ別一覧が
閲覧できる。タグはビルド時に集計され、`.output/public/tags.json` としても
emit される (外部利用可)。

## `NO_NETWORK_FETCH`

build 時の OGP 取得 (`@[card]` 記法) をネットワーク呼び出しごと無効化
するフラグ。

- `NO_NETWORK_FETCH=1`: fetch を 1 回も行わず、全てを failure fallback に
  倒す。card 記法はホスト名だけを使った簡易カードとして表示される。
- 未設定 or 空文字: 通常の OGP 取得 (`open-graph-scraper` + 画像ダウンロード)
  を実行する。

CI では fork PR のみ `'1'` に昇格する (`.github/workflows/test.yml` の
`generate` ジョブ)。メンテナのブランチ (upstream PR) と main push では
fetch を実行する。
