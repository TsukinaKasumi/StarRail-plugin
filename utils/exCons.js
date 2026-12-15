import fs from 'fs'
import { pluginRoot, _path } from './path.js'

/**
 * 奇缘星魂（额外星魂）节点 ID（与 miao-plugin 保持一致）：
 * 景元 120401、黄泉 130801、丹恒·饮月 121301，以及通用规则 avatarId * 100 + 1
 */
const KNOWN_EX_POINT_IDS = [120401, 130801, 121301]

const EX_RANK_KEYS = [
  'exCons',
  'ex_rank',
  'extra_rank',
  'ex_cons',
  'exRankList',
  'exRankIdList',
  'ex_rank_list',
  'ex_ranks'
]

/**
 * 判断原始数据对象是否显式携带了奇缘星魂字段
 * @param {object} ds
 * @returns {boolean}
 */
export function hasExplicitExRankField (ds) {
  if (!ds || typeof ds !== 'object') return false
  return EX_RANK_KEYS.some(key => ds[key] !== undefined && ds[key] !== null)
}

/**
 * 从角色数据对象解析奇缘星魂数量（0 或正整数）
 * @param {object} ds 角色原始或转换后数据
 * @param {number|string} [avatarId] 角色 ID（可选，优先于 ds.avatarId/ds.id）
 * @returns {number}
 */
export function resolveExCons (ds, avatarId) {
  if (!ds || typeof ds !== 'object') return 0
  let exCons = Number(ds.exCons ?? ds.ex_rank ?? ds.extra_rank ?? ds.ex_cons) || 0
  if (!exCons) {
    if (Array.isArray(ds.exRankList)) exCons = ds.exRankList.length
    else if (Array.isArray(ds.exRankIdList)) exCons = ds.exRankIdList.length
    else if (Array.isArray(ds.ex_rank_list)) exCons = ds.ex_rank_list.length
    else if (ds.ex_ranks && typeof ds.ex_ranks === 'object') exCons = Object.keys(ds.ex_ranks).length
  }
  if (!exCons) {
    const id = Number(avatarId ?? ds.avatarId ?? ds.id)
    const skills = ds.behaviorList || ds.skillTreeList || ds.skills || ds.skillTree
    if (Array.isArray(skills) && skills.length > 0) {
      const exPointIds = id ? [...KNOWN_EX_POINT_IDS, id * 100 + 1] : KNOWN_EX_POINT_IDS
      const activated = skills.some(s => {
        if (!s) return false
        const pid = Number(s.id ?? s.pointId ?? s.point_id)
        if (!exPointIds.includes(pid)) return false
        if (s.is_activated === false) return false
        if (s.level !== undefined && Number(s.level) <= 0 && s.is_activated !== true) return false
        return true
      })
      if (activated) exCons = 1
    }
  }
  return exCons
}

/**
 * 从本地面板缓存读取 uid 下各角色的奇缘星魂映射（avatarId -> exCons）
 * @param {string|number} uid
 * @returns {Map<number, number>}
 */
export function loadPanelExConsMap (uid) {
  const map = new Map()
  if (!uid) return map
  const setEx = (rawId, exCons) => {
    if (!exCons || rawId == null) return
    const id = Number(rawId)
    if (!id) return
    if (!map.has(id)) map.set(id, exCons)
    // 强化形态（2xxx）同时映射回原始 ID（1xxx），兼容战绩 API 返回原始 ID 的场景
    const idStr = String(id)
    if (idStr.length === 4 && idStr.startsWith('2')) {
      const origId = Number('1' + idStr.slice(1))
      if (!map.has(origId)) map.set(origId, exCons)
    }
  }

  const filePath = `${pluginRoot}/data/panel/${uid}.json`
  try {
    if (fs.existsSync(filePath)) {
      const list = JSON.parse(fs.readFileSync(filePath, 'utf8'))
      if (Array.isArray(list)) {
        for (const item of list) {
          if (!item || item.avatarId == null) continue
          setEx(item.avatarId, resolveExCons(item, item.avatarId))
        }
      }
    }
  } catch (err) {
    // 缓存读取失败不影响主流程
  }

  // 回退读取 miao-plugin 面板数据（只读，兼容旧版面板缓存尚未重同步的场景）
  const miaoPath = `${_path}/data/PlayerData/sr/${uid}.json`
  try {
    if (fs.existsSync(miaoPath)) {
      const miaoData = JSON.parse(fs.readFileSync(miaoPath, 'utf8'))
      const avatars = miaoData && miaoData.avatars
      if (avatars && typeof avatars === 'object') {
        for (const [idKey, av] of Object.entries(avatars)) {
          if (!av || typeof av !== 'object') continue
          const id = av.id ?? idKey
          setEx(id, resolveExCons(av, id))
        }
      }
    }
  } catch (err) {
    // miao 数据读取失败不影响主流程
  }

  return map
}

/**
 * 递归为战绩/卡片/模拟宇宙等渲染数据中的角色列表补充 exCons 字段：
 * - 若接口本身携带奇缘星魂字段（哪怕为 0），以接口为准；
 * - 若接口未携带任何奇缘星魂字段，则回退本地面板缓存。
 * @param {any} root
 * @param {string|number} [uid]
 * @param {Map<number, number>} [panelMap]
 * @returns {any}
 */
export function enrichTreeExCons (root, uid, panelMap) {
  if (!root || typeof root !== 'object') return root
  const map = panelMap || loadPanelExConsMap(uid)
  const visited = new WeakSet()

  const walk = (node) => {
    if (!node || typeof node !== 'object' || visited.has(node)) return
    visited.add(node)

    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object') {
          if (item.rank !== undefined && (item.id != null || item.avatarId != null) &&
            (item.element !== undefined || item.rarity !== undefined || item.level !== undefined)) {
            const id = Number(item.avatarId ?? item.id)
            if (hasExplicitExRankField(item)) {
              item.exCons = resolveExCons(item, id)
            } else {
              item.exCons = resolveExCons(item, id) || map.get(id) || 0
            }
          } else {
            walk(item)
          }
        }
      }
      return
    }

    for (const val of Object.values(node)) {
      if (val && typeof val === 'object') {
        walk(val)
      }
    }
  }

  walk(root)
  return root
}
