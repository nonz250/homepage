# AI エージェント向けの決まり

作業の前に README.md を読む。サイトの動かし方、記事の設定、公開の流れは README.md に書いてあり、このファイルでは繰り返さない。

## ドキュメント

- README.md は人向けの手順だけにする。記法の対応や制限を README.md に足さない。
- 記法の制限は、エラーが出ずに表示が崩れるものと、マージしたあとで初めて失敗するものだけを、このファイルの「記事の本文」に書く。

## 記事と生成

- 記事を変えるときは `site-articles/` と `images/` だけを編集する。`articles/` と `public/` を手で変えるのは、README.md の「公開した記事を消す、slug を変える」と、`publish-qiita.yml` の「失敗したときの直し方」に従うときだけにする。
- `public/` の記事の `id` を消さない。消すと、次の投稿で同じ記事が Qiita に二重に作られる。
- `npm run generate` は、ルートと `frontend/` で別の処理をする。ルートは Zenn 用と Qiita 用の記事を作り、`frontend/` はサイトをビルドする。
- 原稿も画像も変えていない記事は、ルートの generate を実行しても差分が出ないように保つ。差分が出ると、変えていない Qiita の記事まで更新される。

## 記事の設定

- 原稿の項目は `scripts/lib/schema/article.ts` と `frontend/content/schema/article.ts` の両方で定義している。項目を変えるときは両方を直す。
- コードブロックの言語指定の読み方は `frontend/utils/markdown/parseCodeFenceInfo.ts` と `scripts/lib/syntax/transforms/transformDiffCode.ts` の両方に書いている。Zenn の読み方に合わせてあるので、変えるときは両方を直す。
- 色分けする言語と別の名前は `frontend/constants/codeLanguages.ts` で決めている。別の名前は Zenn で色が付くとは限らない。付かないものを足すときは、「記事の本文」にも書く。
- 下書きかどうかは `published` で決まる。Qiita の `private` は限定共有を表す別の項目なので、下書きの代わりに使わない。`qiita.config.json` の `includePrivate` も限定共有の設定で、下書きの除外には関係しない。

## 記事の本文

本文は [Zenn の記法](https://zenn.dev/zenn/articles/markdown-guide)で書く。次に挙げる制限は、守らなくても PR の CI が失敗しないので、原稿を書くときに確かめる。

どの公開先に出す記事でも、次の点を守る。

- サイトが対応している `:::` の名前は、`frontend/utils/markdown/rehypeAssertNoZennLeftovers.ts` の `SUPPORTED_CONTAINER_NAMES` にある。`@[ ]` の名前は、同じファイルの `SUPPORTED_EMBED_NAMES` か、`frontend/utils/markdown/remarkZennEmbed.ts` の `ZENN_EMBED_SERVICE_NAMES` にある。ほかの名前は使わない。`:::note` のように、サイトのビルドが失敗せずに表示だけが崩れるものがある。
- `> [!NOTE]` などの囲みの前後には空行を入れる。空行なしで囲みを続けると、1 つの囲みにまとまって 2 つ目の `[!TIP]` が文字のまま表示されるが、エラーは出ない。
- `@[slideshare]`、`@[speakerdeck]`、`@[docswell]`、`@[jsfiddle]`、`@[figma]`、`@[blueprintue]` は、資料が非公開か削除済みのときや、スライドの番号が総数を超えたときも、ビルドが失敗しない。記事に書いたら、枠の中の表示をブラウザで確かめる。
- カードや埋め込みにする URL は、前後に空行を入れて 1 行に書く。空行が無いと、Zenn ではカードになるが、サイトではリンクのままになる。箇条書き、表、引用、`:::message` の中の URL も、サイトではリンクのままになる。
- GitHub のファイルの URL は、ブランチ名ではなくコミットを含むものにする。ブランチ名の URL では、元のファイルが変わると、記事に表示されるコードも変わる。
- `^[内容]` の中の、対になっていない `[` と `]` の前には `\` を付ける。URL のすぐ後ろに `^[内容]` を書くときは、間に空白を入れる。脚注の中に別の脚注を書かない。Zenn で番号が崩れる。
- `diff` のコードブロックでは、変えない行の先頭に空白を 1 つ入れる。入れないと、`<` か `>` で始まる行にも Zenn で差分の色が付く。
- HTML と PHP が混ざったコードの言語名は `blade` にする。`php` にすると、HTML のタグが PHP のコードとして色分けされる。
- `html-embed` は、Qiita に出さない記事だけで使う。`html-embed` に書いた JavaScript、リンク先、フォーム、`<link>`、`<iframe>`、`checkbox` と `radio` 以外の入力欄は、エラーが出ずに取り除かれる。図の高さは `vh` で指定しない。枠の高さが中身に合わせて変わるので、図がほとんど見えなくなる。

Zenn に出す記事では、次の点も守る。

- コードブロックの言語名に `env` と `golang` を使わず、`dotenv` と `go` を使う。`env` と `golang` は Zenn で色が付かない。
- サイトにも出す記事では `@[codesandbox]` を使わない。サイトと Zenn で、受け付ける URL の形が違う。

Qiita に出す記事では、次の点も守る。マージしたあとの検査で失敗すると、ほかの記事も投稿されない。PR の CI はこの検査を実行しないので、`npm run generate` のあとに `npm run assert:forbidden-patterns` で確かめる。下書きと公開日時前の記事は `public/` に出力されないので、`published` を `true`、`published_at` を過去の日時にして確かめる。確かめたら原稿を元に戻し、生成で変わった `articles/` と `public/` のファイルも `git restore` で元に戻す。新しくできたファイルは手で消す。`articles/` のファイルは、もう一度生成しても `published: true` のまま残り、コミットすると Zenn で公開される。

- `scripts/lib/constants.ts` の `UNSUPPORTED_ZENN_EMBED_NAMES` にある `@[slideshare]` などの埋め込み、`html-embed`、`js ts:foo.js` のように言語名を 2 つ書いてファイル名を付けたコードブロック、ファイル名に `<` を含むコードブロック、`$` で囲む数式の中の `^[内容]` を使わない。Qiita 用の生成が失敗する。公開日時前の記事では PR の CI が本文を変換しないので、公開日時を過ぎてから初めて失敗し、ほかの記事も投稿されなくなる。
- `:::details` の中には、装飾の無い文章を 1 段落だけ書く。空行、リンク、コード、箇条書きなどを入れると変換されず、マージしたあとの検査で失敗する。
- コードの中に `:::message`、`:::details`、`@[card](URL)` のような記法を書かない。`<script>` は、箇条書きと引用の外にあるコードブロックの中にだけ書く。`:::` の囲みを使った記事では、囲みの始まりより後ろに `:::` で始まる行を途中に含むコードブロックか HTML があれば、そのコードブロックか HTML から後ろに `<script>` を書かない。箇条書きと引用の中にも `@[card](URL)` のような記法を書かない。マージしたあとの検査で失敗する。
- `@[youtube]` には動画の URL を書く。動画 ID を書くと、ID の文字だけが表示される。
- `$$` で囲む数式を使わない。`$` で囲む数式には、`\{` や `\\` のような `\` と記号の組と、2 つ以上の `*` を書かない。生成で数式が崩れる。
- 行や項目の先頭の `~~` と、チェックボックスの `- [ ]` を使わない。生成で記号の前に `\` が入り、文字のまま表示される。
- 文の途中や箇条書きに書いた URL と、日本語をそのまま含む URL では、`&` と、記号や空白の隣にある `_` の前に、生成で `\` が入ることがある。`npm run generate` のあとに、`public/` の記事の URL を確かめる。

## Qiita

- `qiita pull` を workflow に追加しない。Qiita 側の記事が `public/` に書き込まれる。`qiita.config.json` の `includePrivate` を `true` にすると、限定共有の記事も書き込まれ、公開リポジトリにコミットされるおそれがある。

## 検証

- サイトをビルドして確かめるときは `NO_NETWORK_FETCH=1` を付ける。リンクカードのリンク先と、GitHub のファイルへの通信が無くなる。GitHub のファイルの URL は、コードではなくリンクカードになる。原稿と `NO_NETWORK_FETCH` の有無を変えずにビルドし直すと、前に取得した GitHub のファイルが使われる。取得し直すときは `frontend/.data` を消す。
- サイトをビルドしたあとに、`bash scripts/assert-no-drafts.sh` で下書きの混入を、`bash scripts/assert-no-external-images.sh` で外部画像の混入を確かめる。
- 検査が失敗しても、`scripts/assert-*.sh` を外したり緩めたりしない。下書きや限定共有の記事の公開を防いでいる。
- `bash scripts/assert-icons-rendered.sh` で、GitHub と X のアイコンが HTML に入っていることを確かめる。スクリプトの個数の定数は、ヘッダーかトップのアイコンを意図して増減したときだけ変える。
- `bash scripts/assert-single-main.sh` で、`<main>` がページごとに 1 つだけであることを確かめる。`<main>` は `frontend/layouts/default.vue` が出すので、ページや部品には書かない。
