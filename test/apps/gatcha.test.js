import { test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import '../helpers/globals.mjs'
import { bootFakeRoot } from '../helpers/boot.mjs'
import { makeRecordSet, writePluginGatcha } from '../helpers/factories.mjs'

const sandbox = bootFakeRoot()
register('../helpers/hooks.mjs', import.meta.url)
const { Gatcha } = await import('../../apps/gatcha.js')

test('跃迁统计、记录和分析按命令指定的卡池展示', async () => {
  const uid = '100000001'
  writePluginGatcha(sandbox, uid, makeRecordSet([1, 11, 12, 21, 22].map(type => ({ type }))))
  const plugin = new Gatcha()
  const cases = [
    ['*联动统计', 21], ['＊光锥联动统计', 22], ['#星铁角色跃迁统计', 11],
    ['*常驻抽卡统计', 1], ['#sr武器记录', 12], ['铁道角色分析', 11],
    ['*跃迁统计', 0]
  ]
  for (const [msg, type] of cases) {
    let result
    const e = {
      msg,
      message: [],
      user: { getUid: () => uid },
      runtime: { render: (name, path, data) => { result = data } }
    }
    plugin.e = e
    await plugin.gatcha(e)
    assert.equal(result.type, type, msg)
    assert.equal(result.totalNum, type ? 1 : 5, msg)
  }
})
