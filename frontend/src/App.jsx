import { useEffect, useState, createContext, useContext } from 'react'
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom'
import { api } from './api'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import MyTasks from './pages/MyTasks'
import Updates from './pages/Updates'
import AssignTask from './pages/AssignTask'
import TeamView from './pages/TeamView'
import TeamDetail from './pages/TeamDetail'
import OrgPage from './pages/OrgPage'
import { timeAgo } from './components'

const UserContext = createContext(null)
export const useUser = () => useContext(UserContext)

function NotifBell() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])

  async function load() { try { setItems(await api.notifications()) } catch {} }
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t) }, [])

  const unread = items.filter(n => !n.is_read).length

  async function clickItem(n) {
    if (!n.is_read) { await api.markRead(n.id); load() }
  }

  return (
    <div className="notif-bell">
      <button className="ghost" onClick={() => setOpen(!open)}>
        🔔 {unread > 0 && <span className="notif-dot" />}
      </button>
      {open && (
        <div className="notif-panel">
          {items.length === 0 && <div className="notif-item muted">No notifications yet</div>}
          {items.map(n => (
            <div key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`} onClick={() => clickItem(n)}>
              <div>{n.text}</div>
              <div className="time">{timeAgo(n.created_at)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function Layout({ children }) {
  const { user, logout } = useUser()
  const hasTeam = user.subtree_size > 0 || user.is_admin
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">work<span>log_</span></div>
        <NavLink to="/" end className="nav-link">Dashboard</NavLink>
        <NavLink to="/tasks" className="nav-link">My tasks</NavLink>
        <NavLink to="/updates" className="nav-link">Daily updates</NavLink>
        {hasTeam && <NavLink to="/assign" className="nav-link">Assign task</NavLink>}
        {hasTeam && <NavLink to="/team" className="nav-link">Team view</NavLink>}
        {hasTeam && <NavLink to="/org" className="nav-link">People</NavLink>}
        <div className="sidebar-footer">
          <div className="name">{user.name}</div>
          <div>{user.title}</div>
          <button className="ghost small" onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="main">
        <div className="topbar"><NotifBell /></div>
        {children}
      </main>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    if (!localStorage.getItem('token')) { setLoading(false); return }
    api.me().then(setUser).catch(() => {}).finally(() => setLoading(false))
  }, [])

  function logout() {
    localStorage.removeItem('token')
    setUser(null)
    navigate('/login')
  }

  async function onLogin() {
    const me = await api.me()
    setUser(me)
    navigate('/')
  }

  if (loading) return <div className="login-wrap muted">Loading…</div>

  return (
    <UserContext.Provider value={{ user, logout, refreshUser: async () => setUser(await api.me()) }}>
      <Routes>
        <Route path="/login" element={<Login onLogin={onLogin} />} />
        {!user && <Route path="*" element={<Navigate to="/login" />} />}
        {user && (
          <>
            <Route path="/" element={<Layout><Dashboard /></Layout>} />
            <Route path="/tasks" element={<Layout><MyTasks /></Layout>} />
            <Route path="/updates" element={<Layout><Updates /></Layout>} />
            <Route path="/assign" element={<Layout><AssignTask /></Layout>} />
            <Route path="/team" element={<Layout><TeamView /></Layout>} />
            <Route path="/team/:id" element={<Layout><TeamDetail /></Layout>} />
            <Route path="/org" element={<Layout><OrgPage /></Layout>} />
            <Route path="*" element={<Navigate to="/" />} />
          </>
        )}
      </Routes>
    </UserContext.Provider>
  )
}
