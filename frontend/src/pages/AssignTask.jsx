import { useEffect, useState } from 'react'
import { api } from '../api'
import { Pill, fmtDate } from '../components'

export default function AssignTask() {
  const [people, setPeople] = useState([])
  const [assigned, setAssigned] = useState([])
  const [form, setForm] = useState({ title: '', description: '', assigned_to: '', priority: 'medium', deadline: '' })
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  async function load() {
    setPeople(await api.subtree())
    setAssigned(await api.assignedByMe())
  }
  useEffect(() => { load().catch(() => {}) }, [])

  function set(k, v) { setForm(f => ({ ...f, [k]: v })) }

  async function submit() {
    setError(''); setOk(false)
    if (!form.title.trim() || !form.assigned_to) { setError('Title and assignee are required'); return }
    try {
      await api.createTask({
        ...form,
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
      })
      setForm({ title: '', description: '', assigned_to: '', priority: 'medium', deadline: '' })
      setOk(true); setTimeout(() => setOk(false), 3000)
      await load()
    } catch (e) { setError(e.message) }
  }

  return (
    <>
      <div className="page-title">Assign a task</div>
      <div className="page-sub">They'll get a notification and can accept or reject it.</div>

      <div className="card">
        <label>Task title</label>
        <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Set up CI pipeline" />
        <label>Description</label>
        <textarea value={form.description} onChange={e => set('description', e.target.value)} />
        <div className="row">
          <div>
            <label>Assign to</label>
            <select value={form.assigned_to} onChange={e => set('assigned_to', e.target.value)}>
              <option value="">Choose a person…</option>
              {people.map(p => <option key={p.id} value={p.id}>{p.name} — {p.title}</option>)}
            </select>
          </div>
          <div>
            <label>Priority</label>
            <select value={form.priority} onChange={e => set('priority', e.target.value)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
          <div>
            <label>Deadline</label>
            <input type="date" value={form.deadline} onChange={e => set('deadline', e.target.value)} />
          </div>
        </div>
        {error && <div className="error">{error}</div>}
        <button onClick={submit}>{ok ? '✓ Assigned' : 'Assign task'}</button>
      </div>

      <div className="card mt">
        <div className="page-title" style={{ fontSize: 16 }}>Tasks you've assigned</div>
        {assigned.length === 0 && <div className="muted mt">Nothing assigned yet.</div>}
        {assigned.map(t => (
          <div key={t.id} className="task-row">
            <div>
              <div className="task-title">{t.title}</div>
              <div className="task-meta">to {t.assigned_to_name} · due {fmtDate(t.deadline)}</div>
              {t.rejection_reason && <div className="task-desc" style={{ color: 'var(--red)' }}>Rejected: {t.rejection_reason}</div>}
            </div>
            <Pill value={t.status} />
          </div>
        ))}
      </div>
    </>
  )
}
