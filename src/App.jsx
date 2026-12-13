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
  const [appointments, setAppointments] = useState(() => {
    const saved = loadFromStorage('twincare:appointments', [])
    return Array.isArray(saved) ? saved : []
  })
  const [appointmentModalOpen, setAppointmentModalOpen] = useState(false)
  const [editingAppointment, setEditingAppointment] = useState(null)
  const [deletingAppointment, setDeletingAppointment] = useState(null)
  const [appointmentDraft, setAppointmentDraft] = useState({ title: '', provider: '', date: '', time: '', notes: '', child: '' })
  const nav = [['בית', 'home'], ['האכלות', 'bottle'], ['יומן תורים', 'calendar'], ['תזכורות', 'bell']]

  const sortedAppointments = [...appointments].sort((a, b) =>
    new Date(`${a.date}T${a.time}`).getTime() - new Date(`${b.date}T${b.time}`).getTime(),
  )
  const nextAppointment = sortedAppointments.find((appointment) => new Date(`${appointment.date}T${appointment.time}`) >= new Date())
  const displayedAppointments = active === nav[2][0]
    ? sortedAppointments
    : nextAppointment ? [nextAppointment] : []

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

  function openAppointmentForm(appointment = null) {
    setEditingAppointment(appointment)
    setAppointmentDraft(appointment
      ? { title: appointment.title, provider: appointment.provider, date: appointment.date, time: appointment.time, notes: appointment.notes || '', child: appointment.child }
      : { title: '', provider: '', date: '', time: '', notes: '', child: '' })
    setAppointmentModalOpen(true)
  }

  function closeAppointmentForm() {
    setAppointmentModalOpen(false)
    setEditingAppointment(null)
  }

  function saveAppointment(event) {
    event.preventDefault()
    const appointmentTime = new Date(`${appointmentDraft.date}T${appointmentDraft.time}`)
    if (!appointmentDraft.title.trim() || !appointmentDraft.date || !appointmentDraft.time || !appointmentDraft.child || Number.isNaN(appointmentTime.getTime())) {
      showMessage('יש למלא את כל שדות החובה ולבחור תאריך ושעה תקינים.')
      return
    }

    const appointment = {
      ...appointmentDraft,
      title: appointmentDraft.title.trim(),
      provider: appointmentDraft.provider.trim(),
      notes: appointmentDraft.notes.trim(),
      id: editingAppointment?.id || crypto.randomUUID(),
    }
    const updatedAppointments = editingAppointment
      ? appointments.map((item) => item.id === editingAppointment.id ? appointment : item)
      : [...appointments, appointment]

    try {
      localStorage.setItem('twincare:appointments', JSON.stringify(updatedAppointments))
      setAppointments(updatedAppointments)
      closeAppointmentForm()
      showMessage(editingAppointment ? 'התור עודכן בהצלחה.' : 'התור נשמר בהצלחה.')
    } catch (error) {
      showMessage(`שמירת התור נכשלה: ${error instanceof Error ? error.message : 'שגיאה לא ידועה'}`)
    }
  }

  function deleteAppointment(appointment) {
    setDeletingAppointment(appointment)
  }

  function confirmDeleteAppointment() {
    if (!deletingAppointment) return
    const appointment = deletingAppointment
    const updatedAppointments = appointments.filter((item) => item.id !== appointment.id)
    try {
      localStorage.setItem('twincare:appointments', JSON.stringify(updatedAppointments))
      setAppointments(updatedAppointments)
      setDeletingAppointment(null)
      showMessage('???? ????.')
    } catch (error) {
      showMessage('מחיקת תור? ?????: ' + (error instanceof Error ? error.message : '????? ?? ?????'))
    }
  }

  return <div className="app-shell" dir="rtl">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={() => setActive(nav[0][0])}><span className="brand-mark">T</span><span>Twin<span className="brand-light">Care</span></span></a>
      <div className="family-label">המשפחה שלנו</div>
      <div className="family-chip"><span className="family-avatar">♡</span><span><b>המשפחה שלנו</b><small>שמירה במכשיר הזה</small></span><Icon name="more" size={18}/></div>
      <div className="nav-label">תפריט ראשי</div>
      <nav className="main-nav" aria-label="ניווט ראשי">
        {nav.map(([label, icon]) => <button key={label} className={`nav-item ${active === label ? 'selected' : ''}`} aria-current={active === label ? 'page' : undefined} onClick={() => setActive(label)}><Icon name={icon}/><span>{label}</span>{label === 'תזכורות' && <i className="nav-count">2</i>}</button>)}
      </nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-icon">✦</span><b>כל יום, צעד קטן</b><p>אתם עושים עבודה נפלאה. אנחנו כאן בשבילכם.</p><span className="help-sparkle">✧</span></div><div className="profile"><span className="profile-avatar">♡</span><span><b>TwinCare</b><small>שמירה במכשיר הזה</small></span><Icon name="more" size={18}/></div></div>
    </aside>

    <main className="main-content" id="home">
      <header className="topbar"><div className="breadcrumbs">TwinCare <span>/</span> <b>{active}</b></div><div className="top-actions"><span className="today"><Icon name="calendar" size={17}/> יום שלישי, 24 ביוני</span><button className="icon-button notification-button" aria-label="התראות"><Icon name="bell"/><i/></button><span className="top-avatar">♡</span></div></header>
      <div className="page-content">
        {active === nav[0][0] && <section className="welcome-row"><div><div className="eyebrow"><span className="sun">☼</span> יום נעים, פאוזיה</div><h1>הבית של <span>אליאס ואליאן</span></h1><p className="page-subtitle">כל מה שחשוב ליום שלהם, במקום אחד.</p></div><button className="date-pill"><Icon name="calendar" size={17}/> היום, 24 ביוני <span className="date-dot">⌄</span></button></section>}

        {active !== nav[0][0] && <section className="view-heading"><h1>{active}</h1></section>}
        {(active === nav[0][0] || active === nav[1][0]) && <section className="feeding-section"><div className="section-heading"><div><div className="section-kicker">הקטנטנים שלנו</div><h2>מעקב האכלות <span className="live-dot"/></h2></div><button className="text-link" onClick={() => setActive(nav[1][0])}>כל ההאכלות <Icon name="chevron" size={17}/></button></div>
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
        </section>}

        {active !== nav[1][0] && <div className={`lower-grid ${active === nav[0][0] ? '' : 'single-panel'}`}><section className="panel reminders-panel" hidden={active !== nav[0][0] && active !== nav[3][0]}><div className="panel-heading"><div className="panel-icon reminder-icon"><Icon name="bell" size={18}/></div><div><h2>תזכורות קרובות</h2><p>מחושבות לפי ההגדרות של כל תאום</p></div><button className="more-button panel-more" aria-label="אפשרויות"><Icon name="more"/></button></div>{twins.map((t) => { const latest = twinData[t.id].feedings[0]; const due = latest ? new Date(new Date(latest.at).getTime() + twinData[t.id].interval * 3600000) : null; return <div className="reminder-row" key={t.id}><span className="reminder-time">{due ? getFeedingTime(due.toISOString()) : '—'}</span><span className={`reminder-marker ${t.id === 'elias' ? 'blue-marker' : 'peach-marker'}`}/><div className="reminder-copy"><b>האכלה של {t.name}</b><span>{due ? due.toLocaleDateString('he-IL') : 'תופיע אחרי רישום האכלה'}</span></div><span className="reminder-tag feeding-tag">כל {twinData[t.id].interval} שעות</span></div> })}<button className="panel-footer" onClick={() => setActive(nav[3][0])}>לכל התזכורות <Icon name="chevron" size={16}/></button></section>
          <section className="panel appointments-panel" hidden={active !== nav[0][0] && active !== nav[2][0]}>
            <div className="panel-heading">
              <div className="panel-icon appointment-icon"><Icon name="calendar" size={18}/></div>
              <div><h2>תורים לרופא</h2><p>התורים הקרובים של הקטנטנים</p></div>
              <button type="button" className="add-appointment" onClick={() => { setActive(nav[2][0]); openAppointmentForm() }}><Icon name="plus" size={16}/> הוספת תור</button>
            </div>
            {displayedAppointments.length ? displayedAppointments.map((appointment) => {
              const date = new Date(`${appointment.date}T${appointment.time}`)
              const daysUntil = Math.ceil((date.getTime() - Date.now()) / 86400000)
              const childLabel = appointment.child === 'both' ? 'אליאס ואליאן' : twins.find((twin) => twin.id === appointment.child)?.name
              return <article className="appointment-card saved-appointment" key={appointment.id}>
                <div className="appointment-date"><b>{date.toLocaleDateString('he-IL', { day: '2-digit' })}</b><span>{date.toLocaleDateString('he-IL', { month: 'short' })}</span></div>
                <div className="appointment-info"><b>{appointment.title}</b>{appointment.provider && <span>{appointment.provider}</span>}<small><Icon name="clock" size={13}/> {appointment.time} <i/> עבור {childLabel}</small>{appointment.notes && <p className="appointment-notes">{appointment.notes}</p>}</div>
                <span className="upcoming-tag">{daysUntil < 0 ? 'עבר' : daysUntil === 0 ? 'היום' : `בעוד ${daysUntil} ימים`}</span>
                <div className="appointment-actions"><button type="button" onClick={() => openAppointmentForm(appointment)}>{'\u05e2\u05e8\u05d9\u05db\u05ea \u05ea\u05d5\u05e8'}</button><button type="button" onClick={() => deleteAppointment(appointment)}>{'\u05de\u05d7\u05d9\u05e7\u05ea \u05ea\u05d5\u05e8'}</button></div>
              </article>
            }) : null}
            {active === nav[2][0] && displayedAppointments.length === 0 && <p className="appointment-empty">עדיין לא נשמרו תורים. אפשר להוסיף תור חדש.</p>}
            {active === nav[0][0] && <button className="panel-footer" onClick={() => setActive(nav[2][0])}>לכל התורים <Icon name="chevron" size={16}/></button>}
          </section></div>}

        {active === nav[0][0] && <footer className="page-footer"><span>עם אהבה, לכל רגע קטן <b>♥</b></span><span>הנתונים מעודכנים להיום</span></footer>}
      </div>
    </main>
    {feedingTwin && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) { setFeedingTwin(null); setEditingFeeding(null) } }}><section className="feeding-modal" role="dialog" aria-modal="true" aria-labelledby="feeding-modal-title"><button className="modal-close" onClick={() => { setFeedingTwin(null); setEditingFeeding(null) }} aria-label="סגירה">×</button><div className="modal-kicker">רישום אישי · {feedingTwin.name}</div><h2 id="feeding-modal-title">{editingFeeding ? 'עריכת האכלה' : 'הוספת האכלה'}</h2><p>{editingFeeding ? 'עדכנו את התאריך והשעה של ההאכלה.' : 'ההאכלה תישמר בהיסטוריה האישית של ' + feedingTwin.name + '.'}</p><form onSubmit={addFeeding}><label>תאריך ושעה<input name="at" type="datetime-local" defaultValue={feedingDate} required/></label><button className="modal-submit" type="submit"><Icon name={editingFeeding ? 'clock' : 'plus'} size={18}/>{editingFeeding ? 'שמירת השינויים' : `שמירת ההאכלה עבור ${feedingTwin.name}`}</button></form></section></div>}
    {appointmentModalOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAppointmentForm() }}>
      <section className="feeding-modal appointment-modal" role="dialog" aria-modal="true" aria-labelledby="appointment-modal-title">
        <button type="button" className="modal-close" onClick={closeAppointmentForm} aria-label="סגירה">×</button>
        <div className="modal-kicker">יומן תורים</div>
        <h2 id="appointment-modal-title">{editingAppointment ? 'עריכת תור' : 'הוספת תור'}</h2>
        <form onSubmit={saveAppointment}>
          <label>כותרת התור<input autoFocus required maxLength={100} value={appointmentDraft.title} onChange={(event) => setAppointmentDraft((current) => ({ ...current, title: event.target.value }))} placeholder="למשל: בדיקת רופא ילדים"/></label>
          <label>שם הרופא או המרפאה<input maxLength={100} value={appointmentDraft.provider} onChange={(event) => setAppointmentDraft((current) => ({ ...current, provider: event.target.value }))} placeholder="שם הרופא או המרפאה"/></label>
          <div className="appointment-form-row">
            <label>תאריך<input type="date" required value={appointmentDraft.date} onChange={(event) => setAppointmentDraft((current) => ({ ...current, date: event.target.value }))}/></label>
            <label>שעה<input type="time" required value={appointmentDraft.time} onChange={(event) => setAppointmentDraft((current) => ({ ...current, time: event.target.value }))}/></label>
          </div>
          <label>עבור מי?<select required value={appointmentDraft.child} onChange={(event) => setAppointmentDraft((current) => ({ ...current, child: event.target.value }))}><option value="" disabled>בחירת ילד או ילדים</option><option value="elias">אליאס</option><option value="elian">אליאן</option><option value="both">שניהם</option></select></label>
          <label>הערות (אופציונלי)<textarea rows="3" maxLength={500} value={appointmentDraft.notes} onChange={(event) => setAppointmentDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="מידע נוסף על התור"/></label>
          <div className="appointment-form-actions"><button type="button" className="appointment-cancel" onClick={closeAppointmentForm}>ביטול</button><button type="submit" className="modal-submit">{editingAppointment ? 'שמירת שינויים' : 'שמירת התור'}</button></div>
        </form>
      </section>
    </div>}
    {deletingAppointment && <div className="modal-backdrop" role="presentation"><section className="feeding-modal delete-appointment-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-appointment-title"><h2 id="delete-appointment-title">{'\u05de\u05d7\u05d9\u05e7\u05ea \u05ea\u05d5\u05e8'}</h2><p>{'\u05dc\u05de\u05d7\u05d5\u05e7 \u05d0\u05ea \u05d4\u05ea\u05d5\u05e8'} ?{deletingAppointment.title}?? </p><div className="appointment-form-actions"><button type="button" className="appointment-cancel" onClick={() => setDeletingAppointment(null)}>{'\u05d1\u05d9\u05d8\u05d5\u05dc'}</button><button type="button" className="modal-submit delete-confirm" onClick={confirmDeleteAppointment}>{'\u05de\u05d7\u05d9\u05e7\u05d4'}</button></div></section></div>}
    {message && <div className="toast" role="status">{message}</div>}
  </div>
}

export default App
