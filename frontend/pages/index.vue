<template>
  <div>
    <div class="section-block">
      <div class="profile-container content">
        <div class="profile-image-container">
           <profile-images />
        </div>
        <div class="profile-messages-container">
          <div class="profile-messages">
            <p>
              <a
                href="#"
                class="message hover-underline"
                :class="{active: active1}"
                @click.prevent=""
                @contextmenu.prevent=""
              >
                何かを作ることがとても好きです。
              </a>
            </p>
            <p>
              <a
                href="#"
                class="message hover-underline"
                :class="{active: active2}"
                @click.prevent=""
                @contextmenu.prevent=""
              >
                私の制作物や技術で皆様を少しでも笑顔にしたり、楽にしたりすることで
              </a>
            </p>
            <p>
              <a
                href="#"
                class="message hover-underline"
                :class="{active: active3}"
                @click.prevent=""
                @contextmenu.prevent=""
              >
                より社会を豊かにできればと考え、日々精進して参ります。
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>

    <div class="slant-bg">
      <div class="profile-main-container content">
        <div id="about" class="profile-main">
          <h1 class="my-name">
            保坂　望
          </h1>

          <span class="my-name-en">Nozomi Hosaka</span>

          <div>
            <anchor link="https://github.com/nonz250" :shine="false">
              <font-awesome-icon :icon="faGithub" class="sns-icon github" />
            </anchor>
            <anchor link="https://twitter.com/nonz250" :shine="false">
              <font-awesome-icon :icon="faXTwitter" class="sns-icon twitter" />
            </anchor>
          </div>
        </div>

        <div class="profile-description">
          <p>
            💼&nbsp;&nbsp;<anchor link="https://binc.jp/">
              BASE, Inc.
            </anchor>
            /
            <anchor link="https://pay.co.jp/">
              PAY, Inc.
            </anchor>
          </p>
          <p>🔧&nbsp;&nbsp;Web Application Engineer</p>
          <p>✍&nbsp;&nbsp;Python / PHP / Laravel / CakePHP / JavaScript / Vue.js / Nuxt.js / etc ...</p>
          <p>🏍&nbsp;&nbsp;VULCAN S / Z250</p>
          <p>🎾&nbsp;&nbsp;Tennis</p>
        </div>

        <p>
          大阪の小さな医薬系ソフトウェアハウスを経て、
          <anchor link="https://corp.smaregi.jp/">
            Smaregi,Inc.
          </anchor>
          にてPHPを用いたバックエンドを中心に、Vue.js / Nuxt.jsによるフロントエンドも担当。その後、
          <anchor link="https://binc.jp/">
            BASE, Inc.
          </anchor>
          /
          <anchor link="https://pay.co.jp/">
            PAY, Inc.
          </anchor>
          にてPythonによる決済関係のバックエンドに従事。
        </p>
        <p>
          個人では自作アプリ制作、副業でもアプリ開発やメンター活動などを行っており、日常的にプログラミングに携わっています。<br>
        </p>

        <p>
          ✉️&nbsp;&nbsp;<anchor link="mailto:hosaka.non.work@gmail.com">
            hosaka.non.work@gmail.com
          </anchor>
        </p>
      </div>
    </div>

    <div class="section-block">
      <section id="service" class="section content pt-1">
        <h2>Service</h2>
        <div class="service-container">
          <service title="プログラミング開発支援" icon="code">
            <p>PHP / JavaScript で開発のお手伝いをさせていただきます。</p>
            <p>フレームワークは問いませんが、Laravel / Vue.js / Nuxt.js ならよりスムースに事が進みます。</p>
            <p>設計には十分注意して開発するように心がけております。習得技術についてはご相談時にご確認ください。</p>
            <p>開発支援だけでなく、アプリ制作も承っております。</p>
            <p>ご依頼は直接DMで承っております。</p>
            <p>
              <anchor link="mailto:hosaka.non.work@gmail.com">
                hosaka.non.work@gmail.com
              </anchor>
            </p>
          </service>
          <service title="プログラミングレクチャー" icon="menu_book">
            <p>PHP / JavaScript などのプログラミング言語の習得のお手伝いをさせていただきます。</p>
            <p>フレームワークは Laravel / Vue.js / Nuxt.js などを対象にしています。</p>
            <p>また、業務支援のためのGAS(Google App Script)や、お子様向けのScratchも承っております。</p>
            <p>その他についてはご相談時にご確認ください。</p>
            <p class="vertical">
              <span class="trend">人気商品</span>
              <span class="material-icons-outlined trend">
                trending_up
              </span>
              &nbsp;&nbsp;<anchor link="https://coconala.com/users/1484531/reviews">
                過去の評価はこちら
              </anchor>
              <br>
            </p>
            <p>
              <small>※現在、ココナラでの出品を取りやめております。</small>
            </p>
            <p>
              <anchor link="mailto:hosaka.non.work@gmail.com">
                hosaka.non.work@gmail.com
              </anchor>
            </p>
          </service>
        </div>
      </section>
    </div>

    <div class="slant-bg">
      <section id="works" class="section content pt-1">
        <h2>Works</h2>
        <div class="works">
          <work name="PAY.JP" image-path="images/payjp.webp" :image-width="1200" :image-height="630" link="https://pay.jp/" />
          <work name="スマレジ・デベロッパーズ" image-path="images/smaregi-developers.webp" :image-width="500" :image-height="263" link="https://developers.smaregi.jp/" />
          <work name="スマレジ・アプリマーケット" image-path="images/smaregi-app-market.webp" :image-width="500" :image-height="263" link="https://apps.smaregi.jp/" />
          <work name="スマレジ・POS" image-path="images/smaregi.webp" :image-width="500" :image-height="263" link="https://smaregi.jp/" />
          <work name="のんラボ" image-path="images/nons-labo.webp" :image-width="500" :image-height="263" link="https://labo.nozomi.bike/" attention="私の自作ブログです。" />
          <work name="envas" image-path="images/envas.webp" :image-width="1200" :image-height="630" link="https://envas.jp/" attention="2025/04/04 ローンチ。" />
          <work name="今年の抱負メーカー" image-path="images/ambition.webp" :image-width="572" :image-height="246" link="https://ambition.nozomi.bike/" />
          <work name="Revolver" image-path="images/revolver.webp" :image-width="354" :image-height="155" link="https://revolver.biz/" />
          <work name="旧: Nozomi Hosaka" image-path="images/old_portfolio.webp" :image-width="500" :image-height="253" link="https://portfolio.nozomi.bike/" />
        </div>
      </section>
    </div>

    <div class="section-block">
      <section id="articles" class="section content pt-1">
        <h2>Latest Articles</h2>
        <ul v-if="latestArticles.length > 0" class="articles">
          <li v-for="article in latestArticles" :key="article.slug" class="articles-item">
            <article-card
              :article="article"
              :is-draft="preview && !article.published"
            />
          </li>
        </ul>
        <p v-else class="articles-empty">
          まだ記事がありません。
        </p>
        <p class="articles-footer">
          <nuxt-link to="/articles" class="all-articles-link">
            All Articles →
          </nuxt-link>
        </p>
      </section>
    </div>

    <div class="slant-bg slant-bg--last">
      <section id="contact" class="section content">
        <h2>Contact me</h2>
        <div class="contact-container">
          <p>
            <a
              href="#"
              class="hover-underline"
              :class="{active: contactActive}"
              @click.prevent=""
              @contextmenu.prevent=""
            >
              仕事のご依頼や、ご相談などはお気軽にお問い合わせくださいませ。
            </a>
          </p>

          <anchor link="https://twitter.com/nonz250" :shine="false">
            <font-awesome-icon :icon="faXTwitter" class="sns-icon twitter" />
          </anchor>

          <anchor link="mailto:hosaka.non.work@gmail.com">
            hosaka.non.work@gmail.com
          </anchor>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import Anchor from "~/components/atoms/Anchor.vue";
import ArticleCard from "~/components/parts/ArticleCard.vue";
import ProfileImages from '~/components/parts/ProfileImages.vue'
import Service from '~/components/parts/Service.vue'
import Work from '~/components/parts/Work.vue'
import {FontAwesomeIcon} from "@fortawesome/vue-fontawesome";
import { faGithub, faXTwitter } from "@fortawesome/free-brands-svg-icons";
import { useArticles } from "~/composables/useArticles";
import { useContentPreview } from "~/composables/useContentPreview";
import { INDEX_LATEST_ARTICLES_LIMIT } from "~/constants/article";
import {
  CONTACT_ACTIVE_CHECK_INTERVAL_MS,
  UNDERLINE_DRAW_INITIAL_DELAY_MS,
  UNDERLINE_DRAW_STEP_DELAY_MS,
  UNDERLINE_REDRAW_INTERVAL_MS,
} from "~/constants/timing";

// 最新記事セクション用。preview でない本番ビルドでは useArticles が
// 可視性フィルタ済みの公開記事だけを返し、降順 (新着順) で並ぶ。
const preview = useContentPreview()
const latestArticles = await useArticles({
  preview,
  limit: INDEX_LATEST_ARTICLES_LIMIT,
})

const currentScrollY = ref<number>(0)

const setCurrentScrollPositionY = () => {
  currentScrollY.value = window.scrollY
}

const active1 = ref<boolean>(false)
const active2 = ref<boolean>(false)
const active3 = ref<boolean>(false)
const contactActive = ref<boolean>(false)

const pendingTimeoutIds = new Set<ReturnType<typeof setTimeout>>()

const scheduleTimeout = (fn: () => void, ms: number): ReturnType<typeof setTimeout> => {
  const id = setTimeout(() => {
    pendingTimeoutIds.delete(id)
    fn()
  }, ms)
  pendingTimeoutIds.add(id)
  return id
}

const runDrawUnderLine = () => {
  scheduleTimeout(() => {
    active1.value = true
    scheduleTimeout(() => {
      active2.value = true
      scheduleTimeout(() => {
        active3.value = true
      }, UNDERLINE_DRAW_STEP_DELAY_MS)
    }, UNDERLINE_DRAW_STEP_DELAY_MS)
  }, UNDERLINE_DRAW_INITIAL_DELAY_MS)
}

const resetUnderLine = () => {
  active1.value = false
  active2.value = false
  active3.value = false
}

const setContactActive = () => {
  contactActive.value = currentScrollY.value >= document.body.scrollHeight - window.innerHeight
}

let underlineRedrawIntervalId: ReturnType<typeof setInterval> | null = null
let contactActiveCheckIntervalId: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  setCurrentScrollPositionY()
  document.addEventListener('scroll', setCurrentScrollPositionY)

  runDrawUnderLine()
  underlineRedrawIntervalId = setInterval(() => {
    resetUnderLine()
    runDrawUnderLine()
  }, UNDERLINE_REDRAW_INTERVAL_MS)
  contactActiveCheckIntervalId = setInterval(() => {
    setContactActive()
  }, CONTACT_ACTIVE_CHECK_INTERVAL_MS)
})

onBeforeUnmount(() => {
  document.removeEventListener('scroll', setCurrentScrollPositionY)
  if (underlineRedrawIntervalId !== null) {
    clearInterval(underlineRedrawIntervalId)
    underlineRedrawIntervalId = null
  }
  if (contactActiveCheckIntervalId !== null) {
    clearInterval(contactActiveCheckIntervalId)
    contactActiveCheckIntervalId = null
  }
  pendingTimeoutIds.forEach(clearTimeout)
  pendingTimeoutIds.clear()
})
</script>

<style scoped lang="scss">
@use "assets/scss/color";
@use "assets/scss/size";

.profile-container {
  display: grid;
  gap: 1rem;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  justify-items: center;
  align-items: center;

  > .profile-image-container {
  }

  > .profile-messages-container {
    height: 100%;
    display: grid;
    place-items: center;
    padding: 0 2rem;

    @media screen and (max-width: 600px) {
      padding: 0;
    }

    > .profile-messages {
      > p {
        .message {
          font-size: 1.1rem;
          font-style: italic;
          line-height: 1.7;
          letter-spacing: .3rem;
        }
      }
    }
  }
}

.profile-main-container {
  margin-top: 3rem;

  > .profile-main {
    display: flex;
    align-items: flex-end;
    flex-wrap: wrap;
  }

  > .profile-description {
    margin-top: 1rem;
    display: grid;
    gap: .5rem;
    // `minmax(min(100%, item-size), 1fr)` で、親より狭い端末でも
    // トラック幅が親を超えて横スクロールを誘発しないようにする。
    grid-template-columns: repeat(auto-fit, minmax(min(100%, size.$item-size), 1fr));

    > p {
      margin: 0;
      padding: 0;
    }
  }
}

.sns {
  &-icon {
    font-size: 1.2rem;
    margin-right: .5rem;

    &.twitter {
      color: color.$twitter-blue !important;
    }

    &.github {
      color: color.$black !important;
    }
  }

  &-account {
    display: flex;
    justify-content: flex-start;
    align-items: center;
  }
}

.my-name {
  margin: 0 1rem 0 0;
  padding: 0;
  font-size: 2rem;
  font-weight: normal;
  overflow-wrap: anywhere;

  @media screen and (max-width: size.$breakpoint-mobile) {
    font-size: 1.6rem;
  }

  &-en {
    margin: 0 1rem 0 0;
    font-size: 1.5rem;
    overflow-wrap: anywhere;

    @media screen and (max-width: size.$breakpoint-mobile) {
      font-size: 1.2rem;
    }
  }
}

.section {
  > .service-container, > .works {
    padding-bottom: 2rem;
    display: grid;
    gap: 2rem;
    // モバイル端末 (〜375px) ではトラック幅 330px が親幅を超え
    // 横スクロールを誘発するため、`min(100%, 330px)` で親幅に収める。
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
    justify-items: center;
  }

  > .articles {
    margin: 0;
    padding: 0 0 1rem 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 1rem;

    > .articles-item {
      width: 100%;
    }
  }

  > .articles-empty {
    color: color.$lnk-black;
  }

  > .articles-footer {
    margin: 0;
    padding: 0 0 2rem 0;
    text-align: right;

    > .all-articles-link {
      color: color.$lnk-black;
      font-weight: bold;
      text-decoration: none;

      &:hover {
        text-decoration: underline;
      }
    }
  }

  > .contact-container {
  }
}

.trend {
  color: color.$red;
}
</style>
