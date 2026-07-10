import { useEffect, useState } from 'react'
import { api, getUser } from '../api'

export default function Org() {
  const me = getUser()
  const [people, setPeople] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', title: '', reports_to: '' })
  const [msg, setMsg] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const load = () => api('/users/subtree').then(setPeople).catch(() => {})
  useEffect(() => { load() }, [])

  const create = async () => {
    setMsg('')
    try {
      await api('/users', { method: 'POST', body: { ...form, reports_to: form.reports_to || me.id } })
      setForm({ name: '', email: '', password: '', title: '', reports_to: '' })
      setMsg('User created ✓'); load()
    } catch (e) { setMsg(e.message) }
  }

  const move = async (userId) => {
    const options = [me, ...people].filter(p => p.id !== userId)
    const pick = prompt('New manager — type the number:\n' +
      options.map((p, i) => `${i + 1}. ${p.name}`).join('\n'))
    const idx = parseInt(pick, 10) - 1
    if (isNaN(idx) || !options[idx]) return
    try { await api(`/users/${userId}/reports_to`, { method: 'PATCH', body: { reports_to: options[idx].id } }); load() }
    catch (e) { alert(e.message) }
  }

  return (
    <div>
      <h1>People</h1>
      <div className="panel" style={{ marginTop: 18, maxWidth: 560 }}>
        <h2>Add a person</h2>
        {msg && <div className={msg.includes('✓') ? 'ok' : 'error'}>{msg}</div>}
        <label>Full name</label>
        <input value={form.name} onChange={e => set('name', e.target.value)} />
        <label>Email</label>
        <input value={form.email} onChange={e => set('email', e.target.value)} />
        <label>Temporary password (min 6 chars)</label>
        <input value={form.password} onChange={e => set('password', e.target.value)} />
        <label>Title (e.g. Senior Developer)</label>
        <input value={form.title} onChange={e => set('title', e.target.value)} />
        <label>Reports to</label>
        <select value={form.reports_to} onChange={e => set('reports_to', e.target.value)}>
          <option value="">Me ({me?.name})</option>
          {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className="btn" onClick={create}
          disabled={!form.name.trim() || !form.email.trim() || form.password.length < 6}>Create user</button>
      </div>

      <h2>My subtree</h2>
      {people.length === 0 && <div className="panel muted">No one below you yet.</div>}
      {people.map(p => (
        <div key={p.id} className="task-row">
          <div className="head">
            <span className="t-title">{p.name} <span className="muted" style={{ fontWeight: 400 }}>· {p.title || 'Member'}</span></span>
            <button className="btn sm ghost" onClick={() => move(p.id)}>Change manager</button>
          </div>
          <div className="meta mono">{p.email} · depth {p.hierarchy_path.length}</div>
        </div>
      ))}
    </div>
  )
}
