// パッチノート (日本語訳) のデータ。
// 公式Steamアナウンスを翻訳したものをここに追加していきます。
// 新しい告知の検知は app/api/cron/patch-notes/route.js、
// 翻訳の追加手順は README.md の「パッチノート翻訳の更新」を参照。
// categories のキーは 一般 / ヒーロー / アイテム / バグ修正 / イベント。

export const patchNotes = [
  {
    id: "2026-12-10-holiday-greetings-from-nyc",
    titleJa: "ニューヨークからホリデーのご挨拶（冬イベント）",
    titleEn: "Holiday Greetings from NYC",
    date: "2026-12-10",
    sourceUrl: "https://store.steampowered.com/news/app/1422450/view/708916870625886389",
    summaryJa:
      "冬イベントが開始。マンハッタンに雪と装飾が加わり、勝利でHideout用の記念品3種がもらえる。バランス変更の告知はない。",
    categories: {
      イベント: [
        "開催期間：2026年12月10日（木）〜2027年1月12日（火）",
        "マンハッタンの街に雪とホリデー装飾が追加。Financial Districtには祝祭のツリー、Fairfax Plazaにはアイススケートリンクが登場",
        "試合の合間はHideoutの暖炉で暖まれる",
        "HOLIDAY GIFTS FROM SANTA：イベント期間中に試合に勝利すると、イベント終了後にHideoutへ飾れる記念の小物3種への進捗が得られる",
        "サンタからのギフトは12月25日まで開封できない",
        "ギフトはNice List（良い子リスト）に入ったプレイヤーのみが対象で、Naughty（悪い子）だった場合はツリーの下に石炭しかないかもしれない",
        "The BrokerのBroadwayの旧ブースにホリデー仕様の変化が見られるが、本人の姿はまだ確認されていない。クリスマス前の数日間に再び姿を現すかもしれない（その後、警察に店を閉めさせられるまで）",
      ],
    },
    noteJa: "公式告知内にヒーロー／アイテムのバランス変更はない。",
  },
  {
    id: "2026-11-30-minor-update",
    titleJa: "マイナーアップデート 11-30-2026",
    titleEn: "Minor Update - 11-30-2026",
    date: "2026-11-30",
    sourceUrl: "https://store.steampowered.com/news/app/1422450/view/680768104678034212",
    summaryJa:
      "前日のMid-Boss調整の一部を巻き戻し、Rejuvenatorクリスタルの落下を一律6.5秒に。Unstable Riftの劣勢側耐性ボーナスを削除。",
    categories: {
      一般: [
        "Mid-Boss：Rejuvenatorクリスタルの落下時間が、Mid-Bossを倒したチームのNet Worthリードに依存しなくなった",
        "Mid-Boss：Rejuvenatorクリスタルの落下時間 7.5秒 → 6.5秒",
        "Unstable Rift：劣勢側チームが耐性（resists）を得られなくなった",
      ],
    },
    noteJa: "ヒーロー／アイテム変更なし。全3項目。",
  },
  {
    id: "2026-11-29-minor-update",
    titleJa: "マイナーアップデート 11-29-2026",
    titleEn: "Minor Update - 11-29-2026",
    date: "2026-11-29",
    sourceUrl: "https://store.steampowered.com/news/app/1422450/view/680768104678033485",
    summaryJa:
      "基礎銃ダメージ+4%（一部除く）と基礎体力+25、Hauntsや目標報酬の増加、Mid-Bossの咆哮がNet Worth差に連動。WardenとKelvinが弱体化、BabaとWraithが強化。",
    categories: {
      一般: [
        "Rankedでヒーローをアンロックするのに必要なポイント 35 → 30",
        "基礎銃ダメージ +4%（Haze、Holliday、Venator、Vindicta、Warden、Wraith、Vyper、Kelvin、Lady Geist、Abrams、Rat Kingを除く）",
        "基礎体力 +25",
        "敵チームの平均Net Worthより裕福なプレイヤーの追加リスポーン時間が、+0%〜+20%裕福な範囲でスケールするようになった（従来は+15%〜+30%。10分経過までは発動せず、25分で最大になる点は変わらない）",
        "目標（Objective）の近距離バウンティ分配率 25% → 40%（例：Walkerを単独で倒したプレイヤーがより多く受け取れる）",
        "Troopersが10分以降、目標へ与えるダメージが増加。10分時点で+0%から30分時点で+25%まで上昇（Patronには適用されない）",
        "Hauntsのバウンティの毎分の成長率 1.08% → 1.5%（30分時点で倒すと約9.5%多くのSouls）",
        "Medium Hauntsのバウンティ 71 → 85",
        "Medium Hauntsのバウンティ再出現時間 290秒 → 280秒",
        "Hard Hauntsのバウンティ再出現時間 335秒 → 320秒",
        "Crates：再出現時間 180秒 → 165秒",
        "Haunted Soulsの確保速度 +7%",
        "Mid-Boss：咆哮のHPしきい値とRejuvenatorクリスタルの落下タイマーがチームのNet Worthリード（-15%〜+15%）に連動。15%劣勢時は咆哮がHP10%・タイマー6秒、15%優勢時は咆哮がHP60%・タイマー9秒、互角時は従来通りHP30%・7.5秒",
        "Mid-Boss：用意された音声は6秒／6.5秒／7秒／7.5秒／8秒／9秒で、タイマーと音声は最も近い値に丸められ、着地タイミングと同期する",
        "Mid-Boss：HUDのHPバーに、自チームが咆哮を引き起こすHPを示すマーカーが追加",
      ],
      ヒーロー: [
        "Apollo：Riposte - ノックバックの水平距離を短縮（滞空時間は変わらない）",
        "Baba：Granny Long Legs - 弱近接攻撃もSpiritダメージを与えるようになった（26 + Spirit係数0.32。強近接攻撃の35%の値）",
        "Baba：Feed The Birds - 詠唱中にも近接攻撃ができるようになった",
        "Kelvin：移動速度 6.7m → 6.5m",
        "Kelvin：Arctic Beam - DPSも2.5秒かけて最大まで上昇するようになった（25% → 2.5秒時点で100% DPS）",
        "Warden：スタミナクールダウン 4.5秒 → 5.25秒",
        "Warden：Last Stand - 射程 12m → 11m",
        "Warden：Last Stand - DPS 70 → 65",
        "Warden：Last Stand - Hero Lifesteal 90% → 70%",
        "Warden：Last Stand - T2が追加でHero Lifesteal +20%を与えるようになった",
        "Warden：Last Stand - T2のDPSボーナス +50 → +40",
        "Wraith：Card Trick - T3が追加でカード生成速度を8%上昇させるようになった",
      ],
      バグ修正: [
        "Kelvin：Arctic Beam - 移動速度スロウと発射速度スロウが、初回ヒット時は本来の値の25%から始まり、ビーム接触2.5秒かけて100%まで上昇するようになった（従来はバグで、特にT1取得前はツールチップの表記よりかなり高く始まっていた）",
      ],
    },
    noteJa: "アイテム変更なし。",
  },
  {
    id: "2026-11-27-minor-update",
    titleJa: "マイナーアップデート 11-27-2026",
    titleEn: "Minor Update - 11-27-2026",
    date: "2026-11-27",
    sourceUrl: "https://store.steampowered.com/news/app/1422450/view/680768104678033231",
    summaryJa: "前日に調整されたApolloとBabaへの追い強化のみ。全10項目。",
    categories: {
      ヒーロー: [
        "Apollo：Riposte - 近接攻撃のヒットでも発動するようになった",
        "Apollo：Riposte - クールダウン 22秒 → 20秒",
        "Apollo：Riposte - T2のデバフ持続時間 +1秒 → +1.25秒",
        "Baba：基礎Bullet耐性 -7% → -4%",
        "Baba：Threadsap - クールダウン 28秒 → 26秒",
        "Baba：Threadsap - 弾1発あたりのSpiritダメージ 12 + 0.26 → 18 + 0.3",
        "Baba：Granny Long Legs - クールダウン 32秒 → 30秒",
        "Baba：Granny Long Legs - 強近接攻撃のモーション時間が0.1秒短くなった",
        "Baba：Granny Long Legs - 強近接攻撃のSpiritダメージ係数 0.6 → 0.9",
        "Baba：Feed The Birds - T1の詠唱射程ボーナス +4m → +5m",
      ],
    },
    noteJa: "一般／アイテム／バグ修正の変更なし。",
  },
];

export function getPatchNote(id) {
  return patchNotes.find((p) => p.id === id) || null;
}
