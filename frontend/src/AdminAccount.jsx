import { useEffect, useState } from 'react'
import { Brand } from './Brand'
import { api } from './api'

const accountFields = [['fullName', 'Display name'], ['username', 'Username'], ['email', 'Email']]

function IdentityFields({ account = {} }) {
  return accountFields.map(([name, label]) => <label key={name}>{label}
    <input name={name} type={name === 'email' ? 'email' : 'text'} required
      minLength={name === 'username' ? 3 : 1} maxLength={{ username: 40, email: 254, fullName: 100 }[name]}
      pattern={name === 'username' ? '[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,39}' : undefined}
      autoComplete={{ fullName: 'name', username: 'username', email: 'email' }[name]}
      defaultValue={account[name] || ''} />
  </label>)
}

export function SignIn({ signIn }) {
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    api('/auth/status', { signal: controller.signal }).then(setStatus).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [retry])

  async function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    const setup = status.setupRequired
    setBusy(true)
    setError('')
    try {
      const result = await api(setup ? '/auth/setup' : '/auth/login', { method: 'POST', data })
      signIn(result.token)
    } catch (failure) {
      setError(failure.fields ? [...new Set(Object.values(failure.fields))].join(' ') : failure.message)
      if (setup && failure.status === 409) setRetry(value => value + 1)
    } finally {
      setBusy(false)
    }
  }

  return <main className="login-page">
    <div className="form-card login-card"><Brand />
      <h1>{status?.setupRequired ? 'Set up staff access' : 'Staff sign-in'}</h1>
      {error && <p className="alert error" role="alert">{error}</p>}
      {!status ? (error ? <button className="button outline" onClick={() => { setError(''); setRetry(value => value + 1) }}>Retry</button> :
        <p role="status">Checking staff access…</p>) :
        <form key={String(status.setupRequired)} onSubmit={submit}>
          {status.setupRequired && <p>Create the first administrator account for this clinic.</p>}
          <fieldset className="account-fields" disabled={busy}>
            {status.setupRequired ? <IdentityFields /> :
              <label>Username or email<input name="identifier" autoComplete="username" required maxLength={254} /></label>}
            <label>Password<input name="password" type="password" required maxLength={72}
              minLength={status.setupRequired ? 12 : 1} autoComplete={status.setupRequired ? 'new-password' : 'current-password'} /></label>
            {status.setupRequired && status.setupTokenRequired &&
              <label>Setup code<input name="setupToken" type="password" required autoComplete="off" maxLength={512} /></label>}
            <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : status.setupRequired ? 'Create administrator' : 'Sign in'}</button>
          </fieldset>
        </form>}
    </div>
  </main>
}

export function Credentials({ request, signIn }) {
  const [account, setAccount] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    request('/auth/credentials', { signal: controller.signal }).then(setAccount).catch(failure => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [request])

  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (!data.newPassword) delete data.newPassword
    if (data.newPassword !== (data.confirmPassword || undefined)) {
      setError('The new passwords do not match.')
      setNotice('')
      return
    }
    delete data.confirmPassword
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const { token, user } = await request('/auth/credentials', { method: 'PUT', data })
      form.reset()
      setAccount(user)
      signIn(token)
      setNotice('Account updated. Other sessions have been signed out.')
    } catch (failure) {
      setError(failure.message + (failure.fields ? ' ' + Object.values(failure.fields).join(' ') : ''))
    } finally {
      setBusy(false)
    }
  }

  return <section className="admin-panel"><div className="panel-header"><h2>Staff account</h2></div>
    {error && <p className="alert error" role="alert">{error}</p>}
    {notice && <p className="alert success" role="status">{notice}</p>}
    {!account && !error && <p role="status">Loading account…</p>}
    {account && <form key={[account.username, account.email, account.fullName].join(':')} onSubmit={save}>
      <fieldset className="form-grid" disabled={busy}>
        <IdentityFields account={account} />
        <label>Current password<input name="currentPassword" type="password" autoComplete="current-password" maxLength={72} required /></label>
        <label>New password (optional)<input name="newPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} /></label>
        <label>Confirm new password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={72} /></label>
      </fieldset>
      <p className="account-help">Use at least 12 characters for a new password.</p>
      <button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save account'}</button>
    </form>}
  </section>
}

