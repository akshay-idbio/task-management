import { useEffect, useState } from 'react'
import { api } from '../api'
import { useUser } from '../App'

export default function OrgPage() {
  const { user, refreshUser } = useUser()
  const [people, setPeople] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', title: '', reports_to: '' })
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  async function load() { setPeople(await api.subtree()) }
  useEffect(() => { load().catch(() => {}) }, [])

  function set(k, v) { setForm(f => ({ ...f, [k]: v })) }

  // People I can assign as manager: myself + anyone in my subtree
  const managerOptions = [{ id: user.id, name: `${user.name} (me)` }, ...people]

  async function submit() {
    setError(''); setOk(false)
    if (!form.name || !form.email || !form.password) { setError('Name, email, password required'); return }
    try {
      await api.createUser({ ...form, reports_to: form.reports_to || user.id })
      setForm({ name: '', email: '', password: '', title: '', reports_to: '' })
      setOk(true); setTimeout(() => setOk(false), 3000)
      await load(); await refreshUser()
    } catch (e) { setError(e.message) }
  }

  async function changeManager(personId, newManagerId) {
    setError('')
    try { await api.changeManager(personId, newManagerId || null); await load() }
    catch (e) { setError(e.message) }
  }

  const nameById = Object.fromEntries([[user.id, user.name], ...people.map(p => [p.id, p.name])])

  return (
    <>
      <div className="page-title">People</div>
      <div className="page-sub">Add people to your team and manage who reports to whom.</div>

      <div className="card">
        <div className="page-title" style={{ fontSize: 16 }}>Add a person</div>
        <div className="row mt">
          <div><label>Name</label><input value={form.name} onChange={e => set('name', e.target.value)} /></div>
          <div><label>Title</label><input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Developer" /></div>
        </div>
        <div className="row">
          <div><label>Email</label><input value={form.email} onChange={e => set('email', e.target.value)} /></div>
          <div><label>Password</label><input type="password" value={form.password} onChange={e => set('password', e.target.value)} /></div>
        </div>
        <label>Reports to</label>
        <select value={form.reports_to} onChange={e => set('reports_to', e.target.value)}>
          {managerOptions.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {error && <div className="error">{error}</div>}
        <button onClick={submit}>{ok ? '✓ Added' : 'Add person'}</button>
      </div>

      <div className="card mt">
        <div className="page-title" style={{ fontSize: 16 }}>Your org ({people.length} people)</div>
        {people.length === 0 && <div className="muted mt">No one under you yet.</div>}
        {people.map(p => (
          <div key={p.id} className="task-row">
            <div>
              <div className="task-title">{p.name}</div>
              <div className="task-meta">{p.title} · {p.email}</div>
            </div>
            <div style={{ minWidth: 200 }}>
              <label>Reports to</label>
              <select value={p.reports_to || ''} onChange={e => changeManager(p.id, e.target.value)} style={{ marginBottom: 0 }}>
                {managerOptions.filter(m => m.id !== p.id).map(m => (
                  <option key={m.id} value={m.id}>{nameById[m.id] || m.name}</option>
                ))}
              </select>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
