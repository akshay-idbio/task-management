import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { fmtDate } from '../components'

const STATUS_CONFIG = [
  { key: 'all', label: 'All tasks', icon: '◫' },
  { key: 'pending_acceptance', label: 'Pending', icon: '⌛' },
  { key: 'in_progress', label: 'In progress', icon: '▶' },
  { key: 'on_hold', label: 'On hold', icon: 'Ⅱ' },
  { key: 'done', label: 'Completed', icon: '✓' },
  { key: 'overdue', label: 'Overdue', icon: '!' },
  { key: 'blocked', label: 'Blocked', icon: '◆' },
  { key: 'rejected', label: 'Rejected', icon: '×' },
]

const STATUS_LABELS = {
  pending_acceptance: 'Pending acceptance',
  in_progress: 'In progress',
  on_hold: 'On hold',
  done: 'Completed',
  blocked: 'Blocked',
  rejected: 'Rejected',
}

function startOfToday() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

function isOverdue(task) {
  if (!task.deadline) return false
  if (['done', 'rejected', 'on_hold'].includes(task.status)) return false
  return new Date(task.deadline) < startOfToday()
}

function daysBetween(from, to) {
  const oneDay = 1000 * 60 * 60 * 24
  return Math.max(0, Math.ceil((to - from) / oneDay))
}

function remainingDays(task) {
  if (Number.isFinite(Number(task.remaining_days))) {
    return Math.max(0, Number(task.remaining_days))
  }

  if (!task.deadline) return null
  return daysBetween(startOfToday(), new Date(task.deadline))
}

function dueText(task) {
  if (task.status === 'on_hold') {
    const left = remainingDays(task)
    return left === null
      ? 'Deadline paused while this task is on hold'
      : `Deadline paused · ${left} working day${left === 1 ? '' : 's'} remaining`
  }

  if (!task.deadline) return 'No deadline'
  if (isOverdue(task)) {
    const days = daysBetween(new Date(task.deadline), startOfToday())
    return `${days || 1} day${days === 1 ? '' : 's'} overdue`
  }

  const left = remainingDays(task)
  if (left === 0) return 'Due today'
  if (left === 1) return 'Due tomorrow'
  return `${left} days remaining`
}

function statusForDisplay(task) {
  return isOverdue(task) ? 'overdue' : task.status
}

export default function MyTasks() {
  const [tasks, setTasks] = useState([])
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState('due_date')
  const [reasonDialog, setReasonDialog] = useState(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      setTasks(await api.myTasks())
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [])

  async function act(fn) {
    setError('')
    try {
      await fn()
      setReasonDialog(null)
      setReason('')
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  const counts = useMemo(() => {
    const result = Object.fromEntries(STATUS_CONFIG.map(({ key }) => [key, 0]))
    result.all = tasks.length

    tasks.forEach((task) => {
      const displayStatus = statusForDisplay(task)
      result[displayStatus] = (result[displayStatus] || 0) + 1
    })

    return result
  }, [tasks])

  const shown = useMemo(() => {
    const query = search.trim().toLowerCase()

    const filtered = tasks.filter((task) => {
      const displayStatus = statusForDisplay(task)
      const statusMatch = filter === 'all' || displayStatus === filter
      const textMatch = !query || [
        task.title,
        task.description,
        task.assigned_by_name,
        task.project_name,
      ].some((value) => String(value || '').toLowerCase().includes(query))

      return statusMatch && textMatch
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'priority') {
        const rank = { critical: 4, high: 3, medium: 2, low: 1 }
        return (rank[b.priority] || 0) - (rank[a.priority] || 0)
      }

      if (sortBy === 'newest') {
        return new Date(b.created_at || 0) - new Date(a.created_at || 0)
      }

      if (!a.deadline) return 1
      if (!b.deadline) return -1
      return new Date(a.deadline) - new Date(b.deadline)
    })
  }, [tasks, filter, search, sortBy])

  function openReasonDialog(type, task) {
    setReason('')
    setReasonDialog({ type, task })
  }

  function submitReason() {
    const cleanReason = reason.trim()
    if (!cleanReason || !reasonDialog) return

    if (reasonDialog.type === 'reject') {
      act(() => api.rejectTask(reasonDialog.task.id, cleanReason))
      return
    }

    act(() => api.holdTask(reasonDialog.task.id, cleanReason))
  }

  return (
    <section className="my-tasks-page">
      <header className="tasks-page-header">
        <div>
          <div className="page-title">My tasks</div>
          <div className="page-sub">See what needs attention, what is paused, and what is already complete.</div>
        </div>
      </header>

      <div className="task-status-grid">
        {STATUS_CONFIG.map((item) => (
          <button
            type="button"
            key={item.key}
            className={`task-status-filter status-${item.key} ${filter === item.key ? 'active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            <span className="status-filter-icon">{item.icon}</span>
            <span className="status-filter-copy">
              <strong>{item.label}</strong>
              <small>{counts[item.key] || 0} task{counts[item.key] === 1 ? '' : 's'}</small>
            </span>
            <b>{counts[item.key] || 0}</b>
          </button>
        ))}
      </div>

      <div className="task-toolbar">
        <div className="task-search-wrap">
          <span>⌕</span>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by task, project or assignee..."
          />
        </div>

        <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
          <option value="due_date">Sort: Due date</option>
          <option value="priority">Sort: Priority</option>
          <option value="newest">Sort: Newest</option>
        </select>
      </div>

      {error && <div className="tasks-error">{error}</div>}

      <div className="task-list-shell">
        {loading && <div className="tasks-empty">Loading your tasks...</div>}

        {!loading && shown.length === 0 && (
          <div className="tasks-empty">
            <strong>No matching tasks</strong>
            <span>Try another status or search term.</span>
          </div>
        )}

        {!loading && shown.map((task) => {
          const displayStatus = statusForDisplay(task)
          const progress = Number.isFinite(Number(task.progress_percent))
            ? Math.min(100, Math.max(0, Number(task.progress_percent)))
            : task.status === 'done' ? 100 : 0

          return (
            <article key={task.id} className={`modern-task-card task-${displayStatus}`}>
              <div className="task-color-rail" />

              <div className="modern-task-main">
                <div className="modern-task-topline">
                  <div className="task-project-name">{task.project_name || task.title}</div>
                  <div className={`modern-status-badge badge-${displayStatus}`}>
                    {STATUS_LABELS[displayStatus] || 'Overdue'}
                  </div>
                </div>

                <h3>{task.title}</h3>
                {task.description && <p className="modern-task-description">{task.description}</p>}

                <div className="task-information-row">
                  <span><b>Assigned by</b> {task.assigned_by_name || '—'}</span>
                  <span><b>Due</b> {task.deadline ? fmtDate(task.deadline) : 'Not set'}</span>
                  {task.last_updated_at && <span><b>Updated</b> {fmtDate(task.last_updated_at)}</span>}
                </div>

                <div className="task-badge-row">
                  <span className={`priority-badge priority-${task.priority || 'medium'}`}>
                    {(task.priority || 'medium').toUpperCase()} PRIORITY
                  </span>
                  <span className={`deadline-badge deadline-${displayStatus}`}>
                    {dueText(task)}
                  </span>
                  {task.status === 'on_hold' && task.hold_reason && (
                    <span className="hold-reason-chip">Reason: {task.hold_reason}</span>
                  )}
                </div>

                {!['pending_acceptance', 'rejected'].includes(task.status) && (
                  <div className="task-progress-block">
                    <div className="task-progress-label">
                      <span>Progress</span>
                      <b>{progress}%</b>
                    </div>
                    <div className="task-progress-track">
                      <i style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}

                {task.rejection_reason && (
                  <div className="task-reason-box rejected-reason">
                    <b>Rejection reason</b>
                    <span>{task.rejection_reason}</span>
                  </div>
                )}
              </div>

              <div className="modern-task-actions">
                {task.status === 'pending_acceptance' && (
                  <>
                    <button className="task-action success-action" onClick={() => act(() => api.acceptTask(task.id))}>
                      Accept task
                    </button>
                    <button className="task-action reject-action" onClick={() => openReasonDialog('reject', task)}>
                      Reject
                    </button>
                  </>
                )}

                {task.status === 'in_progress' && (
                  <>
                    <button className="task-action success-action" onClick={() => act(() => api.updateTaskStatus(task.id, 'done'))}>
                      Mark complete
                    </button>
                    <button className="task-action hold-action" onClick={() => openReasonDialog('hold', task)}>
                      Put on hold
                    </button>
                    <button className="task-action blocked-action" onClick={() => act(() => api.updateTaskStatus(task.id, 'blocked'))}>
                      Mark blocked
                    </button>
                  </>
                )}

                {task.status === 'on_hold' && (
                  <button className="task-action resume-action" onClick={() => act(() => api.resumeTask(task.id))}>
                    Resume work
                  </button>
                )}

                {task.status === 'blocked' && (
                  <button className="task-action resume-action" onClick={() => act(() => api.updateTaskStatus(task.id, 'in_progress'))}>
                    Start working
                  </button>
                )}
              </div>
            </article>
          )
        })}
      </div>

      {reasonDialog && (
        <div className="task-dialog-backdrop" onMouseDown={() => setReasonDialog(null)}>
          <div className="task-reason-dialog" onMouseDown={(event) => event.stopPropagation()}>
            <div className={`dialog-symbol dialog-${reasonDialog.type}`}>
              {reasonDialog.type === 'reject' ? '×' : 'Ⅱ'}
            </div>
            <h3>{reasonDialog.type === 'reject' ? 'Reject this task?' : 'Put this task on hold?'}</h3>
            <p>
              {reasonDialog.type === 'reject'
                ? 'A rejection reason is compulsory and will be visible to the task assigner.'
                : 'The deadline countdown will pause until you resume this task.'}
            </p>

            <label>{reasonDialog.type === 'reject' ? 'REJECTION REASON' : 'HOLD REASON'}</label>
            <textarea
              autoFocus
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={reasonDialog.type === 'reject'
                ? 'Explain clearly why you cannot accept this task...'
                : 'Explain why this task needs to be paused...'}
            />

            <div className="dialog-actions">
              <button className="ghost" onClick={() => setReasonDialog(null)}>Cancel</button>
              <button
                className={reasonDialog.type === 'reject' ? 'dialog-confirm-reject' : 'dialog-confirm-hold'}
                disabled={!reason.trim()}
                onClick={submitReason}
              >
                {reasonDialog.type === 'reject' ? 'Confirm rejection' : 'Confirm hold'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
