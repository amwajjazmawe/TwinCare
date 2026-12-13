import { useEffect, useState } from 'react'
import './App.css'

const twins = [
  { id: 'elias', name: 'אליאס', initials: 'א', color: 'peach', demoOffset: 180 },
  { id: 'elian', name: 'אליאן', initials: 'א', color: 'blue', demoOffset: 155 },
]

const storageKey = (twinId, type) => `twincare:${type}:${twinId}`
const readStoredFeedings = (twinId) => {
  const raw = localStorage.getItem(storageKey(twinId, 'feedings'))
  if (raw === null) return []
  const rows = JSON.parse(raw)
  if (!Array.isArray(rows)) throw new Error('היסטוריית ההאכלות המקומית אינה בפורמט צפוי.')
  return rows
}
const localDateTime = (date) => {
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 16)
}
const loadFromStorage = (key, fallback) => {
  try {
    const value = localStorage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}
const initialTwinData = Object.fromEntries(twins.map((twin) => {
  const demoTime = new Date(Date.now() - twin.demoOffset * 60000).toISOString()
  return [twin.id, {
    interval: loadFromStorage(storageKey(twin.id, 'interval'), 3),
    feedings: loadFromStorage(storageKey(twin.id, 'feedings'), [{ id: `demo-${twin.id}`, at: demoTime }])
      .filter(({ deletedAt }) => !deletedAt)
      .map(({ id, at }) => ({ id, at }))
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
  }]
}))

function getFeedingTime(dateString) {
  return new Date(dateString).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })
}

function Icon({ name, size = 20 }) {
  const paths = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-7h6v7"/></>,
    bottle: <><path d="M9 3h6M10 3v3l-2 2v12a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V8l-2-2V3"/><path d="M8 11h8M10 15h4"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>,
    plus: <><path d="M12 5v14M5 12h14"/></>,
    chevron: <path d="m9 18 6-6-6-6"/>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function App() {
  const [active, setActive] = useState('בית')
  const [message, setMessage] = useState('')
  const [twinData, setTwinData] = useState(initialTwinData)
  const [feedingTwin, setFeedingTwin] = useState(null)
  const [editingFeeding, setEditingFeeding] = useState(null)
  const [feedingDate, setFeedingDate] = useState('')
  const nav = [['בית', 'home'], ['האכלות', 'bottle'], ['יומן תורים', 'calendar'], ['תזכורות', 'bell']]

  useEffect(() => {
    twins.forEach((twin) => {
      const feedKey = storageKey(twin.id, 'feedings')
      const intervalKey = storageKey(twin.id, 'interval')
      if (localStorage.getItem(feedKey) === null) {
        localStorage.setItem(feedKey, JSON.stringify(initialTwinData[twin.id].feedings))
      }
      if (localStorage.getItem(intervalKey) === null) {
        localStorage.setItem(intervalKey, JSON.stringify(initialTwinData[twin.id].interval))
      }
    })
  }, [])

  function addFeeding(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const twinId = feedingTwin.id
      const at = new Date(form.get('at')).toISOString()
      const localRows = readStoredFeedings(twinId)
      const saved = editingFeeding
        ? { ...editingFeeding, at }
        : { id: crypto.randomUUID(), at }
      const nextRows = editingFeeding
        ? localRows.map((row) => String(row.id) === String(editingFeeding.id) ? { ...row, at } : row)
        : [...localRows, saved]
      if (editingFeeding && !nextRows.some((row) => String(row.id) === String(editingFeeding.id))) nextRows.push(saved)
      localStorage.setItem(storageKey(twinId, 'feedings'), JSON.stringify(nextRows))
      setTwinData((current) => {
        const previous = current[twinId]
        const feedings = editingFeeding
          ? previous.feedings.map((item) => item.id === editingFeeding.id ? saved : item)
          : [saved, ...previous.feedings]
        feedings.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        return { ...current, [twinId]: { ...previous, feedings } }
      })
      setFeedingTwin(null)
      setEditingFeeding(null)
      showMessage(`האכלה נשמרה עבור ${feedingTwin.name}`)
    } catch (error) {
      showMessage(`שמירת ההאכלה נכשלה: ${error instanceof Error ? error.message : 'שגיאה לא ידועה'}`)
    }
  }

  function editFeeding(twin, feeding) {
    setEditingFeeding(feeding)
    setFeedingDate(localDateTime(new Date(feeding.at)))
    setFeedingTwin(twin)
  }

  function deleteFeeding(twin, feeding) {
    if (!window.confirm(`למחוק את ההאכלה של ${twin.name} מ־${new Date(feeding.at).toLocaleString('he-IL')}?`)) return
    try {
      const localRows = readStoredFeedings(twin.id)
      const nextRows = localRows.map((row) => String(row.id) === String(feeding.id)
        ? { ...row, deletedAt: new Date().toISOString() }
        : row)
      localStorage.setItem(storageKey(twin.id, 'feedings'), JSON.stringify(nextRows))
      setTwinData((current) => ({
        ...current,
        [twin.id]: {
          ...current[twin.id],
          feedings: current[twin.id].feedings.filter((item) => item.id !== feeding.id),
        },
      }))
      showMessage(`ההאכלה הוסרה מהרשימה של ${twin.name}; הרשומה נשמרה בארכיון המקומי.`)
    } catch (error) {
      showMessage(`המחיקה נכשלה: ${error instanceof Error ? error.message : 'שגיאה לא ידועה'}`)
    }
  }

  function changeInterval(twinId, value) {
    try {
      const interval = Number(value)
      localStorage.setItem(storageKey(twinId, 'interval'), JSON.stringify(interval))
      setTwinData((current) => ({ ...current, [twinId]: { ...current[twinId], interval } }))
    } catch (error) {
      showMessage(`שמירת מרווח התזכורת נכשלה: ${error instanceof Error ? error.message : 'שגיאה לא ידועה'}`)
    }
  }

  function showMessage(text) {
    setMessage(text)
    window.setTimeout(() => setMessage(''), 4500)
  }

  function openFeedingForm(twin) {
    setEditingFeeding(null)
    setFeedingDate(localDateTime(new Date()))
    setFeedingTwin(twin)
  }

  return <div className="app-shell" dir="rtl">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={() => setActive('בית')}><span className="brand-mark">T</span><span>Twin<span className="brand-light">Care</span></span></a>
      <div className="family-label">המשפחה שלנו</div>
      <div className="family-chip"><span className="family-avatar">♡</span><span><b>המשפחה שלנו</b><small>שמירה במכשיר הזה</small></span><Icon name="more" size={18}/></div>
      <div className="nav-label">תפריט ראשי</div>
      <nav className="main-nav" aria-label="ניווט ראשי">
        {nav.map(([label, icon]) => <button key={label} className={`nav-item ${active === label ? 'selected' : ''}`} onClick={() => setActive(label)}><Icon name={icon}/><span>{label}</span>{label === 'תזכורות' && <i className="nav-count">2</i>}</button>)}
      </nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">✦</span><b>כל יום, צעד קטן</b><p>אתם עושים עבודה נפלאה. אנחנו כאן בשבילכם.</p><span className="help-sparkle">✧</span></div><div className="profile"><span className="profile-avatar">♡</span><span><b>TwinCare</b><small>שמירה במכשיר הזה</small></span><Icon name="more" size={18}/></div></div>
    </aside>

    <main className="main-content" id="home">
      <header className="topbar"><div className="breadcrumbs">TwinCare <span>/</span> <b>{active}</b></div><div className="top-actions"><span className="today"><Icon name="calendar" size={17}/> יום שלישי, 24 ביוני</span><button className="icon-button notification-button" aria-label="התראות"><Icon name="bell"/><i/></button><span className="top-avatar">♡</span></div></header>
      <div className="page-content">
        <section className="welcome-row"><div><div className="eyebrow"><span className="sun">☼</span> יום נעים, פאוזיה</div><h1>הבית של <span>אליאס ואליאן</span></h1><p className="page-subtitle">כל מה שחשוב ליום שלהם, במקום אחד.</p></div><button className="date-pill"><Icon name="calendar" size={17}/> היום, 24 ביוני <span className="date-dot">⌄</span></button></section>

        <section className="feeding-section"><div className="section-heading"><div><div className="section-kicker">הקטנטנים שלנו</div><h2>מעקב האכלות <span className="live-dot"/></h2></div><button className="text-link" onClick={() => setActive('האכלות')}>כל ההאכלות <Icon name="chevron" size={17}/></button></div>
          <div className="twin-grid">{twins.map((t, index) => {
            const data = twinData[t.id]
            const sortedFeedings = [...data.feedings].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
            const lastFeeding = sortedFeedings[0]
            const nextAt = lastFeeding ? new Date(new Date(lastFeeding.at).getTime() + data.interval * 60 * 60 * 1000) : null
            return <article className={`twin-card ${t.color}`} key={t.id}><div className="card-top"><div className="baby-info"><div className="baby-avatar">{t.initials}<span className="avatar-heart">♥</span></div><div><h3>{t.name}</h3><p>התאום {index === 0 ? 'הבכור' : 'הצעיר'}</p></div></div><button className="more-button" aria-label={`אפשרויות עבור ${t.name}`}><Icon name="more"/></button></div>
              <div className="last-feed"><div className="feed-label"><span className="feed-icon"><Icon name="bottle" size={16}/></span> האכלה אחרונה</div><div className="feed-time">{lastFeeding ? getFeedingTime(lastFeeding.at) : '—'}<span>{lastFeeding ? new Date(lastFeeding.at).toLocaleDateString('he-IL') : 'אין עדיין האכלות'}</span></div></div>
              <div className="next-feed"><div><div className="next-label"><Icon name="clock" size={15}/> ההאכלה הבאה · כל {data.interval} שעות</div><div className="next-time">{nextAt ? getFeedingTime(nextAt.toISOString()) : '—'} <small>{nextAt ? nextAt.toLocaleDateString('he-IL') : 'תחושב אחרי האכלה'}</small></div></div><div className="progress-ring"><span>{data.interval}<small>ש׳</small></span></div></div>
              <label className="interval-control">מרווח התזכורת של {t.name}<select aria-label={`מרווח תזכורת עבור ${t.name}`} value={data.interval} onChange={(event) => changeInterval(t.id, event.target.value)}><option value="2">כל שעתיים</option><option value="3">כל 3 שעות</option><option value="4">כל 4 שעות</option></select></label>
              <details className="feeding-history"><summary>היסטוריית האכלות ({sortedFeedings.length})</summary><div className="history-list">{sortedFeedings.map((feeding) => <div className="history-entry" key={feeding.id}><span className="history-datetime"><b>{new Date(feeding.at).toLocaleDateString('he-IL')}</b><span>{getFeedingTime(feeding.at)}</span></span><div className="history-actions"><button type="button" onClick={() => editFeeding(t, feeding)}>עריכה</button><button type="button" onClick={() => deleteFeeding(t, feeding)}>מחיקה</button></div></div>)}</div></details>
              <button className="add-feed" onClick={() => openFeedingForm(t)}><Icon name="plus" size={19}/> הוספת האכלה</button>
          </article>})}</div>
        </section>

        <div className="lower-grid"><section className="panel reminders-panel"><div className="panel-heading"><div className="panel-icon reminder-icon"><Icon name="bell" size={18}/></div><div><h2>תזכורות קרובות</h2><p>מחושבות לפי ההגדרות של כל תאום</p></div><button className="more-button panel-more" aria-label="אפשרויות"><Icon name="more"/></button></div>{twins.map((t) => { const latest = twinData[t.id].feedings[0]; const due = latest ? new Date(new Date(latest.at).getTime() + twinData[t.id].interval * 3600000) : null; return <div className="reminder-row" key={t.id}><span className="reminder-time">{due ? getFeedingTime(due.toISOString()) : '—'}</span><span className={`reminder-marker ${t.id === 'elias' ? 'blue-marker' : 'peach-marker'}`}/><div className="reminder-copy"><b>האכלה של {t.name}</b><span>{due ? due.toLocaleDateString('he-IL') : 'תופיע אחרי רישום האכלה'}</span></div><span className="reminder-tag feeding-tag">כל {twinData[t.id].interval} שעות</span></div> })}<button className="panel-footer" onClick={() => setActive('תזכורות')}>לכל התזכורות <Icon name="chevron" size={16}/></button></section>
          <section className="panel appointments-panel"><div className="panel-heading"><div className="panel-icon appointment-icon"><Icon name="calendar" size={18}/></div><div><h2>תורים לרופא</h2><p>התורים הקרובים של הקטנטנים</p></div><button className="add-appointment" onClick={() => setMessage('יומן התורים המלא יתווסף בשלב הבא')}><Icon name="plus" size={16}/> הוספת תור</button></div><div className="appointment-card"><div className="appointment-date"><b>28</b><span>יוני</span></div><div className="appointment-info"><b>בדיקת רופא ילדים</b><span>ד״ר לוי · מרפאת ילדים</span><small><Icon name="clock" size={13}/> 09:30 <i/> עבור אליאס ואליאן</small></div><span className="upcoming-tag">בעוד 4 ימים</span></div><button className="panel-footer" onClick={() => setActive('יומן תורים')}>לכל התורים <Icon name="chevron" size={16}/></button></section></div>

        <footer className="page-footer"><span>עם אהבה, לכל רגע קטן <b>♥</b></span><span>הנתונים מעודכנים להיום</span></footer>
      </div>
    </main>
    {feedingTwin && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setFeedingTwin(null); setEditingFeeding(null) } }}><section className="feeding-modal" role="dialog" aria-modal="true" aria-labelledby="feeding-modal-title"><button className="modal-close" onClick={() => { setFeedingTwin(null); setEditingFeeding(null) }} aria-label="סגירה">×</button><div className="modal-kicker">רישום אישי · {feedingTwin.name}</div><h2 id="feeding-modal-title">{editingFeeding ? 'עריכת האכלה' : 'הוספת האכלה'}</h2><p>{editingFeeding ? 'עדכנו את התאריך והשעה של ההאכלה.' : 'ההאכלה תישמר בהיסטוריה האישית של ' + feedingTwin.name + '.'}</p><form onSubmit={addFeeding}><label>תאריך ושעה<input name="at" type="datetime-local" defaultValue={feedingDate} required/></label><button className="modal-submit" type="submit"><Icon name={editingFeeding ? 'clock' : 'plus'} size={18}/>{editingFeeding ? 'שמירת השינויים' : `שמירת ההאכלה עבור ${feedingTwin.name}`}</button></form></section></div>}
    {message && <div className="toast" role="status">{message}</div>}
  </div>
}

export default App
