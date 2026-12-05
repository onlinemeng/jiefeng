// 会员规则工作区（线上等级规则 / 线上积分规则 / 客群标签）。根挂 #memberRulesMount（#memberWorkspaceRules 内，intro 保留静态）。
// 请求、校验、prompt / confirm 与 toast 仍在 staff.html 经典脚本中，由 jf:member-rules 事件下发视图状态；
// 表单为受控控件，改动经 updateLevelField / updateRulesField 回写经典脚本。id / class / data-* 与迁移前的静态 HTML 一致。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { callLegacy } from './kit.jsx'
import './styles.css'

// 与经典脚本 LEVEL_FIELDS 保持一致（经典脚本若调整需同步）。
const LEVEL_FIELDS = [['pointsMultiplier', '积分倍率'], ['freePickup', '免费取送'], ['priority', '优先洗护'], ['birthday', '生日礼']]
const MONEY_FIELDS = [['spendThresholdFen', '近12个月累计消费门槛（元）'], ['rechargeThresholdFen', '单次储值门槛（元）']]

const setRulesField = (id, value) => callLegacy('updateRulesField', 'jf:member-rules-field', id, value)

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态。 */
function useRulesView() {
  const [view, setView] = React.useState(null)
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:member-rules', sync)
    if (typeof window.publishRules === 'function') window.publishRules()
    return () => window.removeEventListener('jf:member-rules', sync)
  }, [])
  return view
}

function DomainLabel({ text = '线上' }) {
  return <span className="member-domain-label">{text}</span>
}

function CardTitle({ title, note, label }) {
  return <div className="member-card-title">
    {note ? <div><h3>{title}</h3><p className="member-field-note">{note}</p></div> : <h3>{title}</h3>}
    <DomainLabel text={label} />
  </div>
}

function LevelInputs({ view }) {
  const raw = (index, key, fallback) => view.levelEdits[`${index}:${key}`] ?? fallback
  const update = (index, key) => event => callLegacy('updateLevelField', 'jf:member-rules-level-field', index, key, event.currentTarget.type === 'checkbox' ? event.currentTarget.checked : event.currentTarget.value)
  return view.levels.map((level, index) => <section key={index} className="level-config">
    <div>
      <h4>{level.name}</h4>
      {MONEY_FIELDS.map(([key, label]) => <React.Fragment key={key}>
        <label>{label}</label>
        <input data-level={index} data-key={key} data-money="1" type="number" min="0" step="1" value={raw(index, key, String(level[key] / 100))} onChange={update(index, key)} />
      </React.Fragment>)}
    </div>
    <div>
      {LEVEL_FIELDS.map(([key, label]) => <React.Fragment key={key}>
        <label>{label}</label>
        <input data-level={index} data-key={key} type={key === 'pointsMultiplier' ? 'number' : 'text'} min={key === 'pointsMultiplier' ? '0.01' : undefined} step={key === 'pointsMultiplier' ? '0.1' : undefined} maxLength={key === 'pointsMultiplier' ? undefined : 200} value={raw(index, key, String(level[key] ?? ''))} onChange={update(index, key)} />
      </React.Fragment>)}
      <label>专属客服</label>
      <div className="check-line"><input data-level={index} data-key="concierge" type="checkbox" checked={!!raw(index, 'concierge', !!level.concierge)} onChange={update(index, 'concierge')} /><span>金卡 / 黑金可用</span></div>
    </div>
  </section>)
}

function LevelCard({ view }) {
  return <div className="card">
    <CardTitle title="线上等级规则" />
    <p className="member-field-note">近 12 个月累计已支付消费、单次储值或门店已设等级取最高。</p>
    <div id="levelConfig">
      {view.levelPhase === 'loading' ? <div className="coupon-meta">加载中…</div> : null}
      {view.levelPhase === 'error' ? view.levelMessage : null}
      {view.levelPhase === 'ready' && view.levels ? <LevelInputs view={view} /> : null}
    </div>
    <button type="button" className="btn-gold" onClick={() => callLegacy('saveMemberLevels', 'jf:member-levels-save')}>保存等级配置</button>
  </div>
}

function PointsCard({ view }) {
  return <div className="card">
    <CardTitle title="线上积分规则" />
    <div id="pointsRuleNow" className="coupon-meta">{view.pointsRuleText}</div>
    <label>消费送积分</label>
    <div className="member-point-rule">
      <span>每消费</span>
      <input id="prYuan" type="number" min="1" step="1" aria-label="消费金额" value={view.prYuan} onChange={event => setRulesField('prYuan', event.currentTarget.value)} />
      <span>元 =</span>
      <input id="prPoints" type="number" min="1" step="1" aria-label="获得积分" value={view.prPoints} onChange={event => setRulesField('prPoints', event.currentTarget.value)} />
      <span>积分</span>
    </div>
    <p className="member-field-note">最终积分 = 基础积分 × 当前等级倍率，向下取整。</p>
    <div id="levelPointsTable">
      {view.levels ? <table className="level-points">
        <tr><th>等级</th><th>基础积分</th><th>倍率</th></tr>
        {view.levels.map((level, index) => <tr key={index}><td>{level.name}</td><td>按上方消费金额规则</td><td>{level.pointsMultiplier}倍</td></tr>)}
      </table> : null}
    </div>
    <button type="button" className="btn-primary" onClick={() => callLegacy('savePointsRule', 'jf:points-rule-save')}>保存积分规则</button>
  </div>
}

function TagGroups({ view }) {
  if (view.tagError) return view.tagError
  if (!view.tagGroups) return <div className="coupon-meta">加载中…</div>
  if (!view.tagGroups.length) return <div className="coupon-meta">尚无标签组，请先新增一个。</div>
  return view.tagGroups.map((group, index) => <section key={index} className="customer-tag-group" style={{ padding: '12px 0', borderTop: '1px solid #eee' }}>
    <div className="ext-row">
      <strong>{group.name}{group.status === 'active' ? '' : '（已停用）'}</strong>
      <button type="button" className="mini-btn" disabled={group.status !== 'active'} onClick={() => callLegacy('addCustomerTag', 'jf:customer-tag-add', group.id)}>新增标签</button>
      <button type="button" className="mini-btn" onClick={() => callLegacy('toggleCustomerTagGroup', 'jf:customer-tag-group-toggle', group.id, group.status)}>{group.status === 'active' ? '停用分组' : '启用分组'}</button>
    </div>
    <div className="ext-row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
      {(group.tags || []).length ? group.tags.map(tag => <button key={tag.id} type="button" className="mini-btn" style={{ borderColor: tag.color, color: tag.color }} onClick={() => callLegacy('editCustomerTag', 'jf:customer-tag-edit', tag.id, tag.name, tag.color, tag.status)}>{tag.name}{tag.status === 'active' ? '' : '（停用）'}</button>) : <span className="coupon-meta">暂无标签</span>}
    </div>
  </section>)
}

function TagsCard({ view }) {
  return <div className="card" id="customerTagsCard">
    <CardTitle title="客群标签" note="供档案筛选与服务分群；停用保留历史，不提供硬删除。" label="服务维度" />
    <div className="member-search-row">
      <input id="tagGroupName" maxLength={40} placeholder="新标签组名称" value={view.tagInput} onChange={event => setRulesField('tagInput', event.currentTarget.value)} />
      <button type="button" className="btn-primary" onClick={() => callLegacy('createCustomerTagGroup', 'jf:customer-tag-group-create')}>新增标签组</button>
    </div>
    <div id="customerTagGroups" aria-live="polite"><TagGroups view={view} /></div>
  </div>
}

function OperationsRulesCard({ view }) {
  const rules = view.operationsRules || { storedTiers: [], welcomeCoupon: {}, delivery: {} }
  const money = n => ((Number(n) || 0) / 100).toFixed(2)
  const field = (group, key, value) => callLegacy('updateOperationsRule', 'jf:operations-rule-field', group, key, value)
  return <div className="card">
    <CardTitle title="门店运营规则" note="小程序展示与订单结算统一按此配置计算。金额单位为元。" label="门店" />
    <h4>储值档位</h4>
    {(rules.storedTiers || []).map((tier, index) => <div className="member-point-rule" key={index}><span>充</span><input aria-label={`第${index + 1}档储值金额`} type="number" min="10" step="1" value={view.operationsEdits?.[`tier:${index}:amountFen`] ?? money(tier.amountFen)} onChange={e => field('tier', `${index}:amountFen`, e.currentTarget.value)} /><span>元，赠</span><input aria-label={`第${index + 1}档赠送金额`} type="number" min="0" step="1" value={view.operationsEdits?.[`tier:${index}:bonusFen`] ?? money(tier.bonusFen)} onChange={e => field('tier', `${index}:bonusFen`, e.currentTarget.value)} /><span>元</span></div>)}
    <div><label>新人礼</label><label className="check-line"><input type="checkbox" checked={view.operationsEdits?.welcomeEnabled ?? rules.welcomeCoupon.enabled} onChange={e => field('welcomeCoupon', 'enabled', e.currentTarget.checked)} />启用新人券</label><div className="member-point-rule"><span>满</span><input type="number" min="0" aria-label="新人券使用门槛元" value={view.operationsEdits?.welcomeThreshold ?? money(rules.welcomeCoupon.thresholdFen)} onChange={e => field('welcomeCoupon', 'thresholdFen', e.currentTarget.value)} /><span>减</span><input type="number" min="0" aria-label="新人券面额元" value={view.operationsEdits?.welcomeAmount ?? money(rules.welcomeCoupon.amountFen)} onChange={e => field('welcomeCoupon', 'amountFen', e.currentTarget.value)} /><span>元，有效期</span><input type="number" min="1" max="365" aria-label="新人券有效天数" value={view.operationsEdits?.welcomeDays ?? rules.welcomeCoupon.validDays} onChange={e => field('welcomeCoupon', 'validDays', e.currentTarget.value)} /><span>天</span></div></div>
    <div><label>配送费</label><div className="member-point-rule"><span>单程</span><input type="number" min="0" aria-label="单程配送费元" value={view.operationsEdits?.singleFee ?? money(rules.delivery.singleFen)} onChange={e => field('delivery', 'singleFen', e.currentTarget.value)} /><span>元，往返</span><input type="number" min="0" aria-label="往返配送费元" value={view.operationsEdits?.roundFee ?? money(rules.delivery.roundTripFen)} onChange={e => field('delivery', 'roundTripFen', e.currentTarget.value)} /><span>元，满</span><input type="number" min="0" aria-label="免配送费门槛元" value={view.operationsEdits?.freeThreshold ?? money(rules.delivery.freeThresholdFen)} onChange={e => field('delivery', 'freeThresholdFen', e.currentTarget.value)} /><span>元免配送费</span></div></div>
    <button type="button" className="btn-primary" disabled={view.operationsPhase === 'loading'} onClick={() => callLegacy('saveOperationsRules')}>保存门店运营规则</button>
    {view.operationsMessage ? <p className="coupon-meta">{view.operationsMessage}</p> : null}
  </div>
}

function MemberRules({ view }) {
  return <>
    <div className="member-two-column"><LevelCard view={view} /><PointsCard view={view} /></div>
    <OperationsRulesCard view={view} />
    <TagsCard view={view} />
  </>
}

function MemberRulesShell() {
  const view = useRulesView()
  if (!view) return null
  return <MemberRules view={view} />
}

const host = document.getElementById('memberRulesMount')
if (host) createRoot(host).render(<MemberRulesShell />)
