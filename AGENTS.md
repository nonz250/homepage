# AI エージェント向けの決まり

作業の前に README.md を読む。サイトの動かし方、記事の書き方、公開の流れは README.md に書いてあり、このファイルでは繰り返さない。

## 記事と生成

- 記事を変えるときは `site-articles/` と `images/` だけを編集する。`articles/` と `public/` を手で変えるのは、README.md の「公開した記事を消す、slug を変える」と、`publish-qiita.yml` の「失敗したときの直し方」に従うときだけにする。
- `public/` の記事の `id` を消さない。消すと、次の投稿で同じ記事が Qiita に二重に作られる。
- `npm run generate` は、ルートと `frontend/` で別の処理をする。ルートは Zenn 用と Qiita 用の記事を作り、`frontend/` はサイトをビルドする。
- 原稿も画像も変えていない記事は、ルートの generate を実行しても差分が出ないように保つ。差分が出ると、変えていない Qiita の記事まで更新される。
- `> [!NOTE]` などの囲みの前後には空行を入れる。空行なしで囲みを続けると、1 つの囲みにまとまって 2 つ目の `[!TIP]` が文字のまま表示されるが、エラーは出ない。

## 記事の設定

- 原稿の項目は `scripts/lib/schema/article.ts` と `frontend/content/schema/article.ts` の両方で定義している。項目を変えるときは両方を直す。
- コードブロックの言語指定の読み方は `frontend/utils/markdown/parseCodeFenceInfo.ts` と `scripts/lib/syntax/transforms/transformDiffCode.ts` の両方に書いている。Zenn の読み方に合わせてあるので、変えるときは両方を直す。
- 色分けする言語と別の名前は `frontend/constants/codeLanguages.ts` で決めている。変えるときは README.md の表も直す。別の名前は Zenn で色が付くとは限らないので、付かないものは README.md に書く。
- 下書きかどうかは `published` で決まる。Qiita の `private` は限定共有を表す別の項目なので、下書きの代わりに使わない。`qiita.config.json` の `includePrivate` も限定共有の設定で、下書きの除外には関係しない。
- `@[slideshare]`、`@[speakerdeck]`、`@[docswell]`、`@[jsfiddle]`、`@[figma]`、`@[blueprintue]` は、資料が非公開か削除済みのときや、スライドの番号が総数を超えたときも、ビルドが失敗しない。記事に書いたら、枠の中の表示をブラウザで確かめる。

## Qiita

- `qiita pull` を workflow に追加しない。Qiita 側の記事が `public/` に書き込まれる。`qiita.config.json` の `includePrivate` を `true` にすると、限定共有の記事も書き込まれ、公開リポジトリにコミットされるおそれがある。

## 検証

- サイトをビルドして確かめるときは `NO_NETWORK_FETCH=1` を付ける。リンクカードのリンク先と、GitHub のファイルへの通信が無くなる。GitHub のファイルの URL は、コードではなくリンクカードになる。
- サイトをビルドしたあとに、`bash scripts/assert-no-drafts.sh` で下書きの混入を、`bash scripts/assert-no-external-images.sh` で外部画像の混入を確かめる。
- 検査が失敗しても、`scripts/assert-*.sh` を外したり緩めたりしない。下書きや限定共有の記事の公開を防いでいる。
- `bash scripts/assert-icons-rendered.sh` で、GitHub と X のアイコンが HTML に入っていることを確かめる。スクリプトの個数の定数は、ヘッダーかトップのアイコンを意図して増減したときだけ変える。
- `bash scripts/assert-single-main.sh` で、`<main>` がページごとに 1 つだけであることを確かめる。`<main>` は `frontend/layouts/default.vue` が出すので、ページや部品には書かない。
