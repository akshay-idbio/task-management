import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../api'
import { Pill, fmtDate } from '../components'

export default function TeamDetail() {
  const { id } = useParams()
  const [data, setData] = useState(null)

  useEffect(() => {
    api.memberDetail(id).then(setData).catch(() => {})
  }, [id])

  if (!data) return <div className="muted">Loading…</div>

  return (
    <>
      <Link to="/team" className="muted" style={{ textDecoration: 'none' }}>
        ← Back to team
      </Link>

      <div className="page-title mt">{data.user.name}</div>
      <div className="page-sub">{data.user.title}</div>

      <div className="card">
        <div className="page-title" style={{ fontSize: 16 }}>Tasks</div>
        {data.tasks.length === 0 && <div className="muted mt">No tasks yet.</div>}

        {data.tasks.map((task) => (
          <div key={task.id} className="task-row">
            <div>
              <div className="task-title">
                {task.title} <Pill value={task.priority} />
              </div>
              <div className="task-meta">
                from {task.assigned_by_name} · due {fmtDate(task.deadline)} · {Number(task.progress_percent || 0)}%
              </div>
            </div>
            <Pill value={task.status} />
          </div>
        ))}
      </div>

      <div className="manager-update-section">
        <div className="manager-update-heading">
          <div>
            <h2>Daily task updates</h2>
            <p>Structured progress reported by {data.user.name}.</p>
          </div>
          <span>{data.updates.length} updates</span>
        </div>

        {data.updates.length === 0 && (
          <div className="card muted">No updates logged.</div>
        )}

        <div className="manager-update-list">
          {data.updates.map((update) => (
            <article key={update.id} className={`manager-update-card manager-update-${update.task_status || 'in_progress'}`}>
              <div className="manager-update-top">
                <div>
                  <small>{update.date}</small>
                  <h3>{update.task_title || 'Task update'}</h3>
                </div>
                <div className="manager-update-metrics">
                  <span>{Number(update.hours_spent || 0)} hrs</span>
                  <strong>{Number(update.progress_percent || 0)}%</strong>
                </div>
              </div>

              <div className="manager-update-grid">
                <UpdateField label="Completed" value={update.completed_today} />
                <UpdateField label="Working on" value={update.currently_working_on} />
                <UpdateField label="Next action" value={update.next_action} />
                <UpdateField label="Blocker" value={update.blockers} warning />
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

function UpdateField({ label, value, warning = false }) {
  if (!value) return null
  return (
    <div className={`manager-update-field ${warning ? 'warning' : ''}`}>
      <small>{label}</small>
      <p>{value}</p>
    </div>
  )
}
