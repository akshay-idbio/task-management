import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Pill, fmtDate } from '../components'
import { useUser } from '../App'

export default function Dashboard() {
  const { user } = useUser()
  const [tasks, setTasks] = useState([])
  const [summary, setSummary] = useState('')
  const [blockers, setBlockers] = useState('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { api.myTasks().then(setTasks).catch(() => {}) }, [])

  const pending = tasks.filter(t => t.status === 'pending_acceptance')
  const active = tasks.filter(t => t.status === 'in_progress' || t.status === 'blocked')
  const doneWeek = tasks.filter(t => t.status === 'done' &&
    t.completed_at && (Date.now() - new Date(t.completed_at)) < 7 * 86400000).length
  const overdue = tasks.filter(t => t.deadline && new Date(t.deadline) < new Date() &&
    !['done', 'rejected'].includes(t.status)).length

  async function quickLog() {
    setError('')
    if (!summary.trim()) { setError('Write something about your day first'); return }
    try {
      await api.createUpdate({ summary_text: summary, blockers })
      setSummary(''); setBlockers(''); setSaved(true)
      setTimeout(() => setSaved(false), 3000)
    } catch (e) { setError(e.message) }
  }

  return (
    <>
      <div className="page-title">Hey, {user.name.split(' ')[0]}</div>
      <div className="page-sub">Here's where your work stands today.</div>

      <div className="stats">
        <div className="card stat"><div className="num" style={{ color: 'var(--amber)' }}>{pending.length}</div><div className="label">Awaiting accept</div></div>
        <div className="card stat"><div className="num" style={{ color: 'var(--accent)' }}>{active.length}</div><div className="label">Active</div></div>
        <div className="card stat"><div className="num" style={{ color: 'var(--green)' }}>{doneWeek}</div><div className="label">Done this week</div></div>
        <div className="card stat"><div className="num" style={{ color: overdue ? 'var(--red)' : 'var(--text)' }}>{overdue}</div><div className="label">Overdue</div></div>
      </div>

      {pending.length > 0 && (
        <div className="card" style={{ marginBottom: 20, borderColor: 'var(--amber)' }}>
          <strong>⚠ {pending.length} task{pending.length > 1 ? 's' : ''} waiting for your accept/reject</strong>
          <div className="mt"><Link to="/tasks" className="nav-link" style={{ display: 'inline', padding: 0, color: 'var(--accent)' }}>Review them →</Link></div>
        </div>
      )}

      <div className="card">
        <div className="page-title" style={{ fontSize: 16 }}>Log today's update</div>
        <div className="mt">
          <label>What did you work on?</label>
          <textarea value={summary} onChange={e => setSummary(e.target.value)} placeholder="Fixed the payment webhook bug, started API docs…" />
          <label>Blockers (optional)</label>
          <input value={blockers} onChange={e => setBlockers(e.target.value)} placeholder="Waiting on staging access…" />
          {error && <div className="error">{error}</div>}
          <button onClick={quickLog}>{saved ? '✓ Saved' : 'Save update'}</button>
        </div>
      </div>

      {active.length > 0 && (
        <div className="card mt">
          <div className="page-title" style={{ fontSize: 16 }}>Active tasks</div>
          {active.slice(0, 5).map(t => (
            <div key={t.id} className="task-row">
              <div>
                <div className="task-title">{t.title}</div>
                <div className="task-meta">from {t.assigned_by_name} · due {fmtDate(t.deadline)}</div>
              </div>
              <Pill value={t.status} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
