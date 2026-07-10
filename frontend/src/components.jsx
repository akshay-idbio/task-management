export function Pill({ value }) {
  const labels = {
    pending_acceptance: 'pending', in_progress: 'active', done: 'done',
    blocked: 'blocked', rejected: 'rejected', low: 'low', medium: 'medium', high: 'high',
  }
  return <span className={`pill ${value}`}>{labels[value] || value}</span>
}

export function ProgressBar({ counts }) {
  const done = counts.done, active = counts.in_progress + counts.pending_acceptance, overdue = counts.overdue
  const total = done + active + overdue
  if (total === 0) return <div className="progress"><div style={{ flex: 1 }} /></div>
  return (
    <div className="progress">
      {done > 0 && <div className="seg-done" style={{ flex: done }} />}
      {active > 0 && <div className="seg-active" style={{ flex: active }} />}
      {overdue > 0 && <div className="seg-overdue" style={{ flex: overdue }} />}
    </div>
  )
}

export function timeAgo(iso) {
  if (!iso) return null
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.floor(hrs / 24)}d ago`
}

export function daysSince(iso) {
  if (!iso) return Infinity
  return (Date.now() - new Date(iso).getTime()) / 86400000
}

export function fmtDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}
