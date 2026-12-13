import { useState } from 'react'
import {
  getRememberSessionPreference,
  setRememberSessionPreference,
  supabase,
} from '../lib/supabaseClient'

export default function AuthPanel() {
  const [mode, setMode] = useState('signin')
  const [errorMessage, setErrorMessage] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [remember, setRemember] = useState(getRememberSessionPreference)

  function changeRemember(event) {
    const nextValue = event.target.checked
    setRemember(nextValue)
    setRememberSessionPreference(nextValue)
  }

  async function submitCredentials(event) {
    event.preventDefault()
    setErrorMessage('')
    setNotice('')
    setBusy(true)
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')

    try {
      if (mode === 'signup') {
        const name = String(form.get('name') ?? '').trim()
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: name },
          },
        })
        if (error) throw error
        if (data.session) return
        setMode('signin')
        setNotice(`שלחנו הודעת אימות אל ${email}. אשרו את כתובת האימייל ואז התחברו.`)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'ההתחברות נכשלה. נסו שוב.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-shell" dir="rtl">
    <section className="auth-card">
      <a className="brand auth-brand" href="#home"><span className="brand-mark">T</span><span>Twin<span className="brand-light">Care</span></span></a>
      <div className="auth-baby-mark" aria-hidden="true">♡</div>
      <p className="auth-eyebrow">מרחב אישי למשפחה שלכם</p>
      <h1>{mode === 'signup' ? 'נעים להכיר!' : 'טוב שחזרתם'}</h1>
      <p className="auth-intro">התחברו כדי לשמור ולסנכרן את המידע של התאומים.</p>

      <form className="auth-form" onSubmit={submitCredentials}>
        {mode === 'signup' && <label>שם מלא<input name="name" type="text" autoComplete="name" required placeholder="איך קוראים לכם?" /></label>}
        <label>כתובת אימייל<input name="email" type="email" autoComplete="email" inputMode="email" dir="ltr" required placeholder="name@example.com" /></label>
        <label>סיסמה<input name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength="6" required placeholder="לפחות 6 תווים" /></label>
        <label className="remember-session"><input type="checkbox" checked={remember} onChange={changeRemember} /><span>השאירי אותי מחוברת</span></label>
        <button className="auth-submit" disabled={busy}>{busy ? 'מתחברים…' : mode === 'signup' ? 'יצירת חשבון' : 'התחברות'}</button>
        <button className="auth-secondary" type="button" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setErrorMessage(''); setNotice('') }}>
          {mode === 'signup' ? 'כבר יש לכם חשבון? התחברות' : 'חשבון חדש? הרשמה'}
        </button>
      </form>
      {notice && <p className="auth-notice" role="status">{notice}</p>}
      {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
      <div className="auth-footnote">סיסמאות אינן נשמרות באפליקציה. ניהול ההתחברות וחידוש ה־Session נעשים על ידי Supabase.</div>
    </section>
  </main>
}
