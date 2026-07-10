import { useState } from 'react'
import { api } from '../api'

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const res = await api.login(email, password)
      localStorage.setItem('token', res.access_token)
      await onLogin()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-wrap hive-login">
      <section className="hive-hero">
        <div className="hive-glow hive-glow-one" />
        <div className="hive-glow hive-glow-two" />

        <div className="hive-brand">
          <span className="hive-mark"><i /><i /><i /></span>
          <div className="logo">Work<span>Log</span></div>
        </div>

        <div className="hive-copy">
          <span className="hive-kicker">SIRO TEAM WORKSPACE</span>
          <h1>Daily work,<br /><em>without the chaos.</em></h1>
          <p>Plan, assign and complete work with complete visibility across your team.</p>

          <div className="hive-board">
            <aside>
              <div className="mini-logo"><span className="hive-mark small"><i /><i /><i /></span> WorkLog</div>
              <b>⌂ Dashboard</b>
              <b>☑ My tasks</b>
              <b>✉ Daily updates</b>
              <b>▦ Team view</b>
              <b>◉ People</b>
              <div className="board-project active">▣ Roche</div>
              <div className="board-project">▣ Resume AI</div>
            </aside>
            <main>
              <div className="board-title">Today's work <span>72% complete</span></div>
              <div className="kanban">
                <section>
                  <h3>Pending <span>2</span></h3>
                  <article><strong>Review processing report</strong><small>Due today</small><em>High</em></article>
                  <article><strong>Share deployment update</strong><small>Assigned by Admin</small><em>Medium</em></article>
                </section>
                <section>
                  <h3>In progress <span>2</span></h3>
                  <article><strong>Optimise resume workflow</strong><small>3 subtasks</small><em>AI Team</em></article>
                  <article><strong>Prepare client demo</strong><small>Due tomorrow</small><em>Review</em></article>
                </section>
              </div>
            </main>
            <div className="board-stats">
              <span>Team progress</span>
              <div className="donut"><b>72%</b></div>
              <small>18 of 25 tasks completed</small>
            </div>
          </div>
        </div>
      </section>

      <section className="hive-form-side">
        <div className="hive-login-card">
          <div className="hive-mobile-brand">
            <span className="hive-mark"><i /><i /><i /></span>
            <div className="logo">Work<span>Log</span></div>
          </div>
          <span className="login-kicker">WELCOME BACK</span>
          <h2>Sign in to your workspace</h2>
          <p className="login-tagline">Everything assigned to you, in one place.</p>

          <label>Email address</label>
          <input value={email} onChange={e => setEmail(e.target.value)} placeholder="Work Email" autoComplete="email" onKeyDown={e => e.key === 'Enter' && submit()} />

          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" onKeyDown={e => e.key === 'Enter' && submit()} />

          {error && <div className="error">{error}</div>}

          <button className="login-submit" onClick={submit} disabled={busy}>
            {busy ? 'Signing in…' : 'Login'}
            {!busy && <span>→</span>}
          </button>

          <div className="hive-security">Secure access for authorised SIRO users only.</div>
        </div>
      </section>
    </div>
  )
}
