import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'

function daysAgo(ts) {
  if (!ts) return null
  return Math.floor((Date.now() - new Date(ts)) / 864e5)
}

export default function Team() {
  const [rows, setRows] = useState([])
  const nav = useNavigate()
  useEffect(() => { api('/team/overview').then(setRows).catch(() => {}) }, [])

  return (
    <div>
      <h1>Team view</h1>
      <p className="muted" style={{ margin: '8px 0 20px' }}>Everyone in your subtree — click a card for full detail.</p>
      {rows.length === 0 && <div className="panel muted">No one reports to you yet. Add people from the People page.</div>}
      <div className="grid">
        {rows.map(p => {
          const s = p.stats
          const total = s.done + s.in_progress + s.pending_acceptance + s.blocked
          const w = (n) => total ? `${(n / total) * 100}%` : '0%'
          const d = p.last_update ? daysAgo(p.last_update.created_at) : null
          return (
            <div key={p.id} className="person-card" onClick={() => nav(`/team/${p.id}`)}>
              <div className="name">{p.name}</div>
              <div className="title">{p.title || 'Member'}</div>
              <div className="pbar">
                <div className="done" style={{ width: w(s.done) }} />
                <div className="active" style={{ width: w(s.in_progress + s.pending_acceptance) }} />
                <div className="blocked" style={{ width: w(s.blocked) }} />
              </div>
              <div className="counts">
                {s.done} done · {s.in_progress} active · {s.blocked} blocked
                {p.overdue > 0 && <span style={{ color: 'var(--red)' }}> · {p.overdue} overdue</span>}
              </div>
              <div className={`lastupd ${d === null || d >= 3 ? 'verystale' : d >= 1 ? 'stale' : ''}`}>
                {d === null ? '⚠ never logged an update'
                  : d === 0 ? `Last update: today`
                  : d === 1 ? '⚠ last update: yesterday'
                  : `⚠ no update in ${d} days`}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
