import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { ProgressBar, timeAgo, daysSince } from '../components'

export default function TeamView() {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    api.teamOverview().then(setMembers).finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="muted">Loading team…</div>

  return (
    <>
      <div className="page-title">Team view</div>
      <div className="page-sub">Everyone under you — click a card to drill into their work.</div>

      {members.length === 0 && (
        <div className="card muted">No one reports to you yet. Add people from the People page.</div>
      )}

      <div className="grid grid-3">
        {members.map(m => {
          const c = m.counts
          const days = daysSince(m.last_update?.at)
          return (
            <div key={m.id} className="card member-card" onClick={() => navigate(`/team/${m.id}`)}>
              <div className="task-title">{m.name}</div>
              <div className="muted" style={{ fontSize: 12 }}>{m.title}</div>
              <ProgressBar counts={c} />
              <div className="counts">
                <span style={{ color: 'var(--green)' }}>{c.done} done</span>
                {' · '}
                <span style={{ color: 'var(--accent)' }}>{c.in_progress + c.pending_acceptance} active</span>
                {' · '}
                <span style={{ color: c.overdue ? 'var(--red)' : 'inherit' }}>{c.overdue} overdue</span>
                {c.blocked > 0 && <> {' · '}<span style={{ color: 'var(--red)' }}>{c.blocked} blocked</span></>}
              </div>
              {!m.last_update && <div className="stale bad">⚠ Never logged an update</div>}
              {m.last_update && days >= 2 && <div className={`stale ${days >= 4 ? 'bad' : ''}`}>⚠ No update in {Math.floor(days)} days</div>}
              {m.last_update && days < 2 && <div className="fresh">Last update: {timeAgo(m.last_update.at)}</div>}
            </div>
          )
        })}
      </div>
    </>
  )
}
