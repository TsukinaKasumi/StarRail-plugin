import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { bootFakeRoot } from '../helpers/boot.mjs'

bootFakeRoot()

const { resolveExCons, enrichTreeExCons, hasExplicitExRankField } = await import('../../utils/exCons.js')
const { convertMysAvatarList } = await import('../../utils/panel/mysConverter.js')

const pluginRoot = fileURLToPath(new URL('../../', import.meta.url))

test('resolveExCons: 支持数值、列表、字典及行迹节点识别', () => {
  assert.equal(resolveExCons({ exCons: 1 }), 1)
  assert.equal(resolveExCons({ ex_rank: 1 }), 1)
  assert.equal(resolveExCons({ extra_rank: 1 }), 1)
  assert.equal(resolveExCons({ ex_cons: 1 }), 1)
  assert.equal(resolveExCons({ exRankList: [1] }), 1)
  assert.equal(resolveExCons({ exRankIdList: [101, 102] }), 2)
  assert.equal(resolveExCons({ ex_rank_list: [1] }), 1)
  assert.equal(resolveExCons({ ex_ranks: { 1: {} } }), 1)

  // 行迹节点激活识别（景元 120401 / 黄泉 130801 / 饮月 121301 / 通用 avatarId*100+1）
  assert.equal(resolveExCons({
    avatarId: 1204,
    behaviorList: [{ id: 120401, level: 1 }]
  }), 1)
  assert.equal(resolveExCons({
    id: 1308,
    skills: [{ point_id: 130801, is_activated: true }]
  }), 1)
  assert.equal(resolveExCons({
    id: 1213,
    skills: [{ point_id: 121301, is_activated: false }]
  }), 0)
  assert.equal(resolveExCons({
    avatarId: 1204,
    behaviorList: [{ id: 120401, level: 0 }]
  }), 0)
  assert.equal(resolveExCons({
    id: 1401,
    skillTreeList: [{ pointId: 140101, level: 1 }]
  }), 1)
})

test('enrichTreeExCons: 递归补充挑战/卡片/模拟宇宙角色 exCons 且尊重接口显式 0 值', () => {
  const panelMap = new Map([
    [1204, 1],
    [1308, 1]
  ])
  const data = {
    all_floor_detail: [
      {
        node_1: {
          avatars: [
            { id: 1204, rank: 2, level: 80, element: 'Thunder', rarity: 5 }, // 无显式字段，回退缓存
            { id: 1308, rank: 0, level: 80, element: 'Thunder', rarity: 5, extra_rank: 0 }, // 显式 0，不覆盖
            { id: 1213, rank: 2, level: 80, element: 'Imaginary', rarity: 5, ex_rank_list: [1] } // 接口自带
          ]
        }
      }
    ],
    avatar_list: [
      { id: 1204, rank: 0, level: 80, element: 'Thunder', rarity: 5 }
    ]
  }
  enrichTreeExCons(data, '100000000', panelMap)
  const [a1, a2, a3] = data.all_floor_detail[0].node_1.avatars
  assert.equal(a1.exCons, 1)
  assert.equal(a2.exCons, 0)
  assert.equal(a3.exCons, 1)
  assert.equal(data.avatar_list[0].exCons, 1)
  assert.equal(hasExplicitExRankField(a2), true)
  assert.equal(hasExplicitExRankField({ id: 1204, rank: 0 }), false)
})

test('mysConverter: 转换米游社角色数据时透传 exCons', () => {
  const list = convertMysAvatarList([
    {
      id: 1204,
      name: '景元',
      level: 80,
      rank: 2,
      element: 'Thunder',
      skills: [{ point_id: 120401, is_activated: true }]
    },
    {
      id: 1308,
      name: '黄泉',
      level: 80,
      rank: 0,
      element: 'Thunder',
      extra_rank: 1,
      skills: []
    }
  ])
  assert.equal(list[0].exCons, 1)
  assert.equal(list[1].exCons, 1)
})

test('模板与静态资源: 奇缘星魂本地图标与左上角角标样式完整', () => {
  const logoPath = path.join(pluginRoot, 'resources/panel/resources/ex-cons.png')
  assert.equal(fs.existsSync(logoPath), true)
  assert.ok(fs.statSync(logoPath).size > 0)

  const panelHtml = fs.readFileSync(path.join(pluginRoot, 'resources/panel/new_panel.html'), 'utf8')
  const exIdx = panelHtml.indexOf('ex-cons.png')
  const soulIdx = panelHtml.indexOf('star-soul')
  assert.ok(exIdx > 0 && soulIdx > exIdx, '角色面板奇缘星魂图标应位于星魂显示左边')

  const commonCss = fs.readFileSync(path.join(pluginRoot, 'resources/common/common.css'), 'utf8')
  assert.match(commonCss, /\.detail-avatar \.life-wrap/)
  assert.match(commonCss, /\.avatar \.life-wrap/)
  assert.match(commonCss, /\.avatar \.const-wrap/)

  const templates = [
    'resources/panel/new_card.html',
    'resources/card/card.html',
    'resources/challenge/index.html',
    'resources/challenge/index_all.html',
    'resources/challenge/index_peak.html',
    'resources/challenge/peak_recent.html',
    'resources/rogue/rogue.html',
    'resources/rogue/rogue_locust.html',
    'resources/rogue/rogueTourn.html',
    'resources/rogue/rogueTournNormal.html',
    'resources/rogue/rogueTournWeek.html'
  ]
  for (const tpl of templates) {
    const content = fs.readFileSync(path.join(pluginRoot, tpl), 'utf8')
    assert.ok(content.includes('ex-cons.png'), `${tpl} 应包含 ex-cons.png 图标`)
  }
})
