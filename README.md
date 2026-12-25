# homepage

個人サイト [nozomi.bike](https://nozomi.bike) のソースコードと、ブログ記事の原稿を置いているリポジトリです。1 つの原稿から、サイト、Zenn、Qiita の 3 か所に記事を公開できます。

サイトは Nuxt で作った静的サイトで、コードは `frontend/` にあります。

## ローカルで動かす

Node.js は `frontend/.node-version` に書いてあるバージョンを使います。

```bash
npm --prefix frontend ci
npm --prefix frontend run dev
```

http://localhost:3000 でサイトが開きます。下書きと公開日時前の記事も表示するときは、`CONTENT_PREVIEW=1` を付けて起動します。

```bash
CONTENT_PREVIEW=1 npm --prefix frontend run dev
```

## 記事を書く

| ディレクトリ | 役割 | 編集 |
| --- | --- | --- |
| `site-articles/` | 記事の原稿。サイトはこのファイルを直接読む | **ここだけを編集する** |
| `articles/` | 原稿から作る Zenn 用の記事 | しない。GitHub Actions が生成するときに上書きする |
| `public/` | 原稿から作る Qiita 用の記事 | しない。GitHub Actions が生成するときに上書きする |

1. `site-articles/<slug>.md` を作ります。サイトの URL は `/articles/<slug>` になります。
2. `CONTENT_PREVIEW=1` を付けて起動したサイトで表示を確認し、`published` を `true` にします。
3. 原稿と画像だけをコミットし、main への PR を作ります。更新される Qiita の記事の一覧が、GitHub Actions の「Test」の実行結果のページに出ます。
4. PR を main にマージします。

マージしたあとの公開は自動で進みます。

- サイトは、GitHub Actions の「Deploy homepage」がビルドして本番サーバーに送ります。
- Qiita は、「Publish to Qiita」が `public/` を生成して投稿します。
- Zenn は、「Publish to Qiita」が main にコミットした `articles/` を、Zenn の GitHub 連携が読み込みます。

「Publish to Qiita」が失敗したときは、やり直す前に [publish-qiita.yml](.github/workflows/publish-qiita.yml) の冒頭にある「失敗したときの直し方」を読みます。手順を誤ると、Qiita に同じ記事が二重に投稿されます。

### 記事の設定

原稿の先頭に書きます。

```yaml
---
title: "記事のタイトル"
emoji: "📝"
type: "tech" # tech か idea
topics: ["nuxt", "typescript"] # 小文字の英数字で 1〜5 個。Zenn に出す記事では、ハイフンを使わず 1 個 18 文字まで
published: false # false の間は下書き
published_at: "2026-01-01 21:00" # 公開日時。日本時間
updated_at: "2026-02-01 21:00" # 更新日時。日本時間。記事を直したときに自分で書く。直していなければ書かない
archived: false # true にすると、サイトの記事に「アーカイブ」のマークを付ける。書かなければ false
site: true # サイトに出す。false にすると、サイトには出さず Zenn や Qiita だけに出す
zenn: true # Zenn に出す
zennSlug: "nonz250-example" # zenn が true なら必須。小文字の英数字とハイフンで 12〜50 文字
qiita: true # Qiita に出す
qiitaSlug: "nonz250-example" # qiita が true なら必須。生成するファイルの名前になる
---
```

サイトに出す記事の本文に、`site: false` の記事へのサイト内のリンクを書くと、リンク切れとしてサイトのビルドが失敗します。

### 公開日時を決める

`published_at` と `updated_at` は、どの公開先に出す記事でも `"2026-01-01 21:00"` の形式で、日本時間で書きます。

`"2026-01-01T21:00:00+09:00"` のように時差を付けた形式も使えます。Zenn は時差の付いた形式を受け付けないので、ルートの `npm run generate` が日本時間の `"2026-01-01 21:00"` に変換します。

未来の日時を書いたときに自動で公開されるのは、Zenn だけです。サイトと Qiita は、GitHub の Actions の画面から次の workflow を手動で実行します。

| 公開先 | 実行する workflow | 実行する時期 |
| --- | --- | --- |
| サイト | Deploy homepage | 公開日時を過ぎてから |
| Qiita | Publish to Qiita | 公開日時を過ぎてから。ほかの「Publish to Qiita」が実行中なら、終わってから |

### 使える記法

本文は [Zenn の記法](https://zenn.dev/zenn/articles/markdown-guide)で書きます。サイトが対応している Zenn 独自の記法は次のとおりです。

- `:::message`、`:::message alert`、`:::details`
- `@[card]`、`@[tweet]`、`@[gist]`、`@[youtube]`、`@[codepen]`、`@[codesandbox]`、`@[stackblitz]`
- `mermaid` のコードブロックと、`$` で囲む数式
- `html-embed` のコードブロック。書いた HTML と CSS を図として表示する
- `[^1]` と `[^1]: 内容` の組で書く脚注と、文の中に `^[内容]` と書く脚注
- 画像の幅とキャプション。書き方は「[画像を使う](#画像を使う)」に載せています

補足や警告の囲みは、GitHub と同じ `> [!NOTE]` の形でも書けます。

```md
> [!NOTE]
> 補足の文
```

種類によって、囲みは次のように変わります。

| 書き方 | サイトの表示 | Zenn 用の記事 | Qiita 用の記事 |
| --- | --- | --- | --- |
| `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]` | `:::message` と同じ囲み | `:::message` | `:::note info` |
| `[!WARNING]` | `:::message alert` と同じ囲み | `:::message alert` | `:::note warn` |
| `[!CAUTION]` | `:::message alert` と同じ囲み | `:::message alert` | `:::note alert` |

URL だけを書いた段落は、サイトで次のように表示されます。段落の前後には空行を入れます。

| URL | 表示 |
| --- | --- |
| X のポスト | `@[tweet]` と同じ埋め込み |
| YouTube の動画 | `@[youtube]` と同じ埋め込み |
| GitHub のファイル | 行番号の付いたコード |
| そのほか | `@[card]` と同じリンクカード |

文の途中、箇条書き、表、引用、`:::message`、`> [!NOTE]` などの囲みの中の URL は、リンクのまま表示されます。リンクのまま表示したい URL は `<https://example.com>` のように `< >` で囲みます。

前後の行に空行なしで文がある URL だけの行は、サイトではリンクのままですが、Zenn ではカードや埋め込みになります。

GitHub のファイルは、`https://github.com/<所有者>/<リポジトリ>/blob/<ブランチかコミット>/<パス>` の URL で書きます。

- 末尾に `#L3` を付けると 3 行目だけ、`#L1-L3` を付けると 1〜3 行目だけを表示します。付けなければ、ファイル全体を表示します。
- コードはサイトをビルドするときに取得します。ブランチ名の URL では、元のファイルが変わると、表示されるコードも次のビルドで変わります。変えたくないときは、GitHub でファイルを開いて `y` キーを押し、コミットを含む URL にします。
- 100KB を超えるファイル、画像のようにテキストではないファイル、非公開か存在しないファイル、範囲の外の行を指定した URL、`#L3C1-L5C2` のように列まで指定した URL は、リンクカードになります。GitHub に接続できなかったときも同じです。理由はビルドのログに出ます。
- ローカルでは、原稿を変えないかぎり前に取得した結果が使われます。取得し直すときは `frontend/.data` を消します。
- `?plain=1` の付いた URL は、サイトではコードになりますが、Zenn ではリンクカードになります。

一覧に無い記法は使いません。`@[ ]` と `:::warning` はサイトのビルドが失敗しますが、`:::note` のように、失敗せずに表示だけが崩れるものもあります。

`@[codesandbox]` は、サイトと Zenn の両方に出す記事では使えません。受け付ける URL の形が違うためです。

`^[内容]` には、リンク、太字、文の中のコードを書けます。内容に対になっていない `[` か `]` を書くときは、前に `\` を付けます。本文にそのまま書いた URL の後ろに置くときは、間に空白を入れます。脚注の中に、別の脚注は書きません。Zenn で番号が崩れます。

コードブロックには、言語名のほかにファイル名と差分を指定できます。

| 書き方 | 表示 |
| --- | --- |
| `js:fooBar.js` | コードの上にファイル名が付く |
| `diff js` | `+` で始まる行と `-` で始まる行に色が付く |
| `diff js:fooBar.js` | ファイル名と差分の色が両方付く |

- 差分では、変えない行の先頭に空白を 1 つ入れます。入れないと、`<` か `>` で始まる行にも Zenn で差分の色が付きます。
- サイトで色分けできる言語は、次の表のとおりです。ほかの言語では、ファイル名と差分の色だけが付きます。
- `env` と `golang` は、Zenn では色が付きません。Zenn に出す記事では、`dotenv` と `go` を使います。
- HTML と PHP が混ざったコードは、`blade` と書きます。`php` と書くと、HTML のタグが PHP のコードとして色分けされます。

| 分類 | 言語名 |
| --- | --- |
| Web | `js`、`jsx`、`ts`、`tsx`、`vue`、`html`、`css`、`scss` |
| PHP とテンプレート | `php`、`blade`、`twig` |
| ほかのプログラミング言語 | `python`、`ruby`、`go`、`rust`、`java`、`kotlin`、`swift`、`dart`、`c`、`cpp`、`csharp` |
| シェルとデータの操作 | `bash`、`powershell`、`sql`、`graphql` |
| 設定とデータ | `json`、`yaml`、`yml`、`toml`、`xml`、`ini`、`dotenv`、`apache`、`nginx`、`docker`、`terraform`、`make` |
| 文書 | `md`、`mdc` |

次の別の名前でも、同じ色が付きます。

| 言語名 | 別の名前 |
| --- | --- |
| `js` | `javascript`、`mjs`、`cjs` |
| `ts` | `typescript`、`mts`、`cts` |
| `bash` | `sh`、`shell`、`zsh`、`shellscript` |
| `md` | `markdown` |
| `python` | `py` |
| `ruby` | `rb` |
| `go` | `golang` |
| `rust` | `rs` |
| `kotlin` | `kt`、`kts` |
| `cpp` | `c++` |
| `csharp` | `cs`、`c#` |
| `powershell` | `ps`、`ps1`、`pwsh` |
| `graphql` | `gql` |
| `ini` | `properties` |
| `dotenv` | `env` |
| `docker` | `dockerfile` |
| `terraform` | `tf`、`tfvars` |
| `make` | `makefile` |

`html-embed` には、サイトと Zenn に共通の制限があります。

- JavaScript、リンク、フォーム、外部の CSS とフォントは使えません。入力欄は `checkbox` と `radio` だけ使えます。
- 1 つ 50KB まで書けます。高さが 500px を超えた分は、枠の中でスクロールします。

`html-embed` の画像は `data:image/` の URL で書きます。ほかの URL を書くと、サイトのビルドが失敗します。図の高さは、`vh` ではなく `px` などで指定します。枠の高さは中身に合わせて変わるので、`50vh` のように書くと、図がほとんど見えなくなります。`<style data-theme="dark">` は、Zenn だけで使われます。

Qiita にも出す記事では、次の点に気を付けます。

- `html-embed` は使えません。書くと、Qiita 用の記事の生成が失敗します。
- `:::details` の中には、装飾の無い文章を 1 段落だけ書きます。空行、リンク、コード、箇条書きなどを入れると、マージしたあとの検査で失敗し、記事が投稿されません。
- `@[youtube]` には動画の URL を書きます。動画 ID を書くと、Qiita では ID の文字だけが表示されます。
- YouTube の動画の URL は、`@[youtube]` で書いても URL だけの段落に書いても、Qiita では動画ではなくリンクカードになります。
- GitHub のファイルの URL は、Qiita でもコードになります。大きいファイルとテキストではないファイルは、Qiita ではリンクになります。
- ファイル名か差分を指定したコードブロックには、言語名を 1 つだけ書きます。ファイル名に `<` は使いません。どちらも、守らないと記事の生成が失敗します。
- 文の途中や箇条書きのように、URL だけの段落ではない場所に書いた URL と、日本語をそのまま含む URL では、`&` と、`/_a` のように記号や空白の隣にある `_` の前に、生成で `\` が入ることがあります。投稿したあとに、Qiita での表示を確かめます。
- `$$` で囲む数式は使いません。`$` で囲む数式には、`\{` や `\\` のような `\` と記号の組と、2 つ以上の `*` を書きません。どちらも、生成で数式が崩れます。
- `^[内容]` は、生成で `[^1-inline]` のような脚注に変わります。`$` で囲む数式の中に `^[` を書くと、生成が失敗します。
- 画像のキャプションは、Qiita では左寄せの斜体で表示されます。
- 行や項目の先頭の `~~` と、チェックボックスの `- [ ]` は使いません。生成で記号の前に `\` が入り、打ち消し線やチェックボックスになりません。

### 画像を使う

画像は `images/<記事の名前>/` に置き、本文では `/images/<記事の名前>/sample.png` のように書きます。ディレクトリとファイルの名前には、半角の英数字、ハイフン、アンダースコアを使います。拡張子は小文字の `png`、`jpg`、`jpeg`、`gif`、`webp` のどれかにし、1 枚 3MB までにします。ほかのサイトにある画像の URL は使えません。

画像の幅は URL の後ろに、キャプションは画像のすぐ下の行に書きます。どちらか片方だけでも、リンクを付けた画像でも使えます。

```markdown
![画面の例](/images/sample/photo.png =250x)
*キャプション*
```

- 幅は `=250x` のように、1 以上の整数で書きます。`=250x100` のような高さの指定は、Zenn では使えますが、サイトのビルドと Qiita 用の生成が失敗します。
- 幅を指定する画像の代替テキストには、装飾、URL、`[ ]` を使えません。
- 表の中では、キャプションを使えません。

原稿を変えずに画像だけを差し替えたときは、サイトが自動でデプロイされません。「Deploy homepage」を手動で実行します。

### 公開した記事を消す、slug を変える

生成では、使わなくなった slug のファイルが消えません。原稿を変える PR で、生成済みのファイルも変えます。

| すること | 生成済みのファイル | 公開済みの記事 |
| --- | --- | --- |
| 原稿を消す | `articles/<zennSlug>.md` と `public/<qiitaSlug>.md` も消す | Zenn と Qiita に残るので、それぞれのサイトで消す |
| `zennSlug` を変える | `articles/<元の slug>.md` を消す | Zenn では別の記事になる。元の記事は Zenn のダッシュボードで消す |
| `qiitaSlug` を変える | `git mv` で `public/<元の slug>.md` を新しい slug の名前に変える | Qiita の同じ記事が引き継がれる |

`public/` のファイルには Qiita の記事 ID が入っています。`qiitaSlug` を変えるときにファイルを消すと、同じ記事が Qiita に二重に投稿されます。

`git mv` で名前を変えても、PR に出る一覧には「新規」と「削除」が並びます。新しい名前のファイルに `id` が残っていれば、新しい記事としては投稿されません。

`published`、`zenn`、`qiita` を `false` に戻しても、公開済みの記事は Zenn と Qiita に残ります。取り下げるときは、それぞれのサイトで記事を消します。Zenn の記事は、`published` か `zenn` を `false` に戻す PR で `articles/<zennSlug>.md` も消し、マージしたあとにダッシュボードで消します。ファイルが残っていると、次のデプロイで記事が復活します。

Qiita に公開した記事で、`published` か `qiita` を `false` に戻すか、`published_at` を未来の日時に変えると、Qiita への投稿と更新が止まります。PR に出る一覧には「投稿停止」と表示されます。`public/` のファイルは記事 ID ごと残るので、公開に戻すと Qiita の同じ記事が更新されます。

公開をやめている間も、原稿の `qiitaSlug` は消しません。消すと `public/` に残ったファイルが検査で失敗し、ほかの記事も投稿されなくなります。

Qiita で記事を消したあとに新しい記事として投稿し直すときは、公開に戻す PR で `public/<qiitaSlug>.md` も消します。消し忘れると、Qiita に無い記事を更新しようとして「Publish to Qiita」が失敗し、ほかの記事の公開にも影響します。PR に出る一覧では「新規」ではなく「更新」になります。Qiita に記事が残っているときにファイルを消すと、同じ記事が二重に投稿されます。

## よく使うコマンド

リポジトリのルートで実行します。`npm --prefix frontend` で始まらないコマンドには、ルートでの `npm ci` が先に要ります。

| コマンド | すること |
| --- | --- |
| `npm --prefix frontend run generate` | サイトをビルドする |
| `npm --prefix frontend run typecheck` | サイトの型を検査する |
| `npm --prefix frontend run test:contract` | サイトのテストを実行する |
| `npm run generate` | Zenn 用と Qiita 用の記事を生成し、内容を確かめる |
| `npx zenn preview` | `npm run generate` で生成した記事の、Zenn での表示を確かめる |
| `npm test` | 記事を生成するスクリプトのテストを実行する |

`npm run generate` は、履歴をすべて取得した clone で実行します。生成したファイルをコミットする必要はありません。

## Google Analytics の設定

Google Analytics は Google タグマネージャー経由で読み込みます。`GTM-` で始まるコンテナ ID を、GitHub Actions の secret `NUXT_PUBLIC_GTM_ID` に登録します。
