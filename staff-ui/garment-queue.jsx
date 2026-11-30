// 洗护待办队列呈现：任务行、上一页/下一页、加载/空/失败状态。
// 请求、筛选与异常处理面板（showGarmentException）仍在 staff.html 经典脚本中，由 jf:garment-queue 事件下发视图状态。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { clsx } from 'clsx'
import { Button } from './button.jsx'
import { ListState, EmptyState, callLegacy } from './kit.jsx'
import './styles.css'

const TASK_TYPE_TEXT = { exception: '异常衣物', review: '待复核', missing: '待建档', count_mismatch: '件数不符', overdue: '即将超时' }

const formatTime = value => (typeof window.formatProfileTime === 'function' ? window.formatProfileTime(value) : String(value || '—'))
const orderStatusText = status => {
  const table = typeof ORDER_STATUS_TEXT === 'undefined' ? {} : ORDER_STATUS_TEXT
  return table[status] || status || ''
}
/** 必须原样透传页码：loadGarmentQueue(page) 无参时默认回第 1 页。 */
const reload = (...args) => callLegacy('loadGarmentQueue', 'jf:garment-queue-reload', ...args)

function TaskRow({ task }) {
  const isException = task.taskType === 'exception'
  const openOrder = () => callLegacy('openGarmentOrder', 'jf:order-open', task.order?.orderNo || task.order?.id)
  return <div className={clsx('ops-task', 'jf-ops-task')} data-task-type={task.taskType || ''}>
    <div>
      <b>{task.stageText || task.title || TASK_TYPE_TEXT[task.taskType] || task.taskType}</b>
      <small>{task.garment?.garmentNo || task.order?.orderNo || ''} · {orderStatusText(task.order?.status)}</small>
      {task.detail || task.garment?.statusNote ? <p>{task.detail || task.garment?.statusNote}</p> : null}
      {isException ? <>
        <small>责任人 {task.owner || '未分配'} · 已持续 {Number(task.unresolvedHours || 0)} 小时{task.resolvedAt ? ' · 解决于 ' + formatTime(task.resolvedAt) : ''}</small>
        <p>{task.result || '暂无处理结果'}</p>
      </> : null}
    </div>
    <div className="ops-task-actions">
      {isException ? <Button type="button" variant="outline" size="sm" className="mini-btn" onClick={() => callLegacy('showGarmentException', 'jf:garment-exception-open', task.garment)}>处理 / 历史</Button> : null}
      <Button type="button" variant="outline" size="sm" className="mini-btn ok" onClick={openOrder}>查看{isException ? '衣物' : '订单'}</Button>
      <small>{task.createdAt ? formatTime(task.createdAt) : ''}</small>
    </div>
  </div>
}

/** 沿用线上账本的上一页/下一页样式；按钮由 React 渲染，点击直接触发经典脚本的翻页请求。 */
function QueuePager({ page, total, totalPages }) {
  if (!(totalPages > 1)) return null
  return <div className="online-ledger-pagination" aria-label="洗护待办分页">
    <span>共 {total} 项 · 第 {page}/{totalPages} 页</span>
    <div>
      <Button type="button" variant="outline" size="sm" className="btn-line" disabled={page <= 1} onClick={() => reload(page - 1)}>上一页</Button>
      <Button type="button" variant="outline" size="sm" className="btn-line" disabled={page >= totalPages} onClick={() => reload(page + 1)}>下一页</Button>
    </div>
  </div>
}

/** 模块脚本晚于经典脚本 init 执行，挂载后重新发布当前视图状态，避免错过首次事件。 */
function useGarmentQueueView() {
  const [view, setView] = React.useState({ phase: 'idle' })
  React.useEffect(() => {
    const sync = event => setView(event.detail)
    window.addEventListener('jf:garment-queue', sync)
    if (typeof window.publishGarmentQueue === 'function') window.publishGarmentQueue()
    return () => window.removeEventListener('jf:garment-queue', sync)
  }, [])
  return view
}

function GarmentQueue() {
  const view = useGarmentQueueView()
  const { phase, tasks = [] } = view
  const retryPage = view.page || 1
  return <>
    <ListState phase={phase} loadingText="正在汇总洗护待办…" error={view.message} onRetry={() => reload(retryPage)} />
    {phase === 'ready' && tasks.length === 0 ? <EmptyState title="当前没有符合条件的待办任务" /> : null}
    {phase === 'ready' ? tasks.map((task, index) => <TaskRow key={task.id || `${task.taskType}-${task.garment?.id || task.order?.orderNo}-${index}`} task={task} />) : null}
    {phase === 'ready' ? <QueuePager page={view.page} total={view.total} totalPages={view.totalPages} /> : null}
  </>
}

const host = document.getElementById('garmentQueueList')
if (host) createRoot(host).render(<GarmentQueue />)
