import { useEffect, useState } from 'react'
import { ArrowRight, List, Pencil, UserPlus, UserRound } from 'lucide-react'
import { Brand } from './Brand'
import { api } from './api'

const accountFields = [['fullName', 'Display name'], ['username', 'Username'], ['email', 'Email']]

function UsernameField({ username }) {
  return <label>Username<input name="username" autoComplete="username" required minLength={3} maxLength={40}
    pattern={'[a-zA-Z0-9][a-zA-Z0-9._\\-]{2,39}'} defaultValue={username || ''} /></label>
}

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

  return <main className="staff-login">
    <div className="staff-login-brand"><Brand /></div>
    <div className="staff-login-scene">
      <div className="staff-login-art" aria-hidden="true" />
      <div className="staff-login-card">
        <div className="staff-login-mark" aria-hidden="true"><UserRound size={24} /></div>
        <h1>{status?.setupRequired ? 'Set up staff access' : 'Staff sign-in'}</h1>
        {error && <p className="alert error" role="alert">{error}</p>}
        {!status ? (error ? <button className="button outline" onClick={() => { setError(''); setRetry(value => value + 1) }}>Retry</button> :
          <p role="status">Checking staff access…</p>) :
          <form key={String(status.setupRequired)} onSubmit={submit}>
            <fieldset className="account-fields" disabled={busy}>
              {status.setupRequired ? <IdentityFields /> :
                <label>Username<input name="identifier" autoComplete="username" required maxLength={254} /></label>}
              <label>Password<input name="password" type="password" required maxLength={72}
                minLength={status.setupRequired ? 12 : 1} autoComplete={status.setupRequired ? 'new-password' : 'current-password'} /></label>
              {status.setupRequired && status.setupTokenRequired &&
                <label>Setup code<input name="setupToken" type="password" required autoComplete="off" maxLength={512} /></label>}
              <button className="button primary staff-login-submit" type="submit">
                {busy ? 'Please wait…' : status.setupRequired ? 'Create administrator' : 'Sign in'}<ArrowRight size={17} />
              </button>
            </fieldset>
          </form>}
      </div>
    </div>
  </main>
}

export function Credentials({ request, signIn }) {
  const [view, setView] = useState('')
  const [staff, setStaff] = useState([])
  const [localPin, setLocalPin] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [removing, setRemoving] = useState(null)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState(null)

  useEffect(() => {
    if (!view) return
    const controller = new AbortController()
    Promise.all([request('/auth/staff', { signal: controller.signal }), api('/auth/status', { signal: controller.signal })])
      .then(([accounts, status]) => {
        setStaff(accounts)
        setLocalPin(status.localPin)
      }).catch(error => {
        if (!controller.signal.aborted) setFeedback({ error: error.message })
      })
    return () => controller.abort()
  }, [request, view])

  const selected = staff.find(account => account.id === selectedId)
  const passwordMin = localPin ? 4 : 12

  function open(next) {
    setView(value => value === next ? '' : next)
    setSelectedId('')
    setRemoving(null)
    setFeedback(null)
  }

  async function submit(event, action) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    setPending(true)
    setFeedback(null)
    try {
      if (action === 'add') {
        const user = await request('/auth/staff', { method: 'POST', data })
        form.reset()
        setFeedback({ notice: user.username + ' was added.' })
      } else if (action === 'delete') {
        await request('/auth/staff/' + encodeURIComponent(removing.id), { method: 'DELETE', data })
        setStaff(accounts => accounts.filter(account => account.id !== removing.id))
        setFeedback({ notice: removing.username + ' was deleted.' })
        setRemoving(null)
      } else {
        if (!data.newPassword) delete data.newPassword
        const path = selected.isCurrent ? '/auth/credentials' : '/auth/staff/' + encodeURIComponent(selected.id)
        const result = await request(path, { method: selected.isCurrent ? 'PUT' : 'PATCH', data })
        if (selected.isCurrent) signIn(result.token)
        const username = selected.isCurrent ? result.user.username : result.username
        setStaff(accounts => accounts.map(account => account.id === selected.id ? { ...account, username } : account))
        setSelectedId('')
        setFeedback({ notice: 'Account updated.' })
      }
    } catch (error) {
      setFeedback({ error: error.fields ? Object.values(error.fields).join(' ') : error.message })
    } finally {
      setPending(false)
    }
  }

  return <section className="admin-panel">
    <div className="panel-header"><h2>Staff users</h2></div>
    <div className="staff-user-actions" aria-label="User management">
      {[[ 'list', 'User list', List ], [ 'add', 'Add user', UserPlus ], [ 'edit', 'Edit user', Pencil ]].map(([id, label, Icon]) =>
        <button key={id} className={'button ' + (view === id ? 'primary' : 'outline')} type="button"
          aria-expanded={view === id} disabled={pending} onClick={() => open(id)}><Icon size={17} />{label}</button>)}
    </div>
    {feedback?.error && <p className="alert error" role="alert">{feedback.error}</p>}
    {feedback?.notice && <p className="alert success" role="status">{feedback.notice}</p>}
    {view === 'list' && <div className="staff-user-panel">
      <ul className="staff-list">{staff.map(user => <li key={user.id}>
        <strong>{user.username}</strong>
        {user.isCurrent ? <span>Current account</span> :
          <button className="button outline compact" type="button" aria-label={'Delete ' + user.username}
            disabled={pending} onClick={() => { setRemoving(user); setFeedback(null) }}>Delete</button>}
      </li>)}</ul>
      {removing && <form key={removing.id} onSubmit={event => submit(event, 'delete')}>
        <p>Delete <strong>{removing.username}</strong> and end their access?</p>
        <fieldset className="account-fields" disabled={pending}>
          <CurrentPassword />
          <div className="row-actions">
            <button className="button outline" type="button" onClick={() => setRemoving(null)}>Cancel</button>
            <button className="button primary" type="submit">{pending ? 'Deleting…' : 'Delete user'}</button>
          </div>
        </fieldset>
      </form>}
    </div>}
    {view === 'add' && <form className="staff-user-panel" onSubmit={event => submit(event, 'add')}>
      <fieldset className="form-grid" disabled={pending}>
        <UsernameField />
        <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={passwordMin} maxLength={72} /></label>
      </fieldset>
      <button className="button primary" type="submit" disabled={pending}>{pending ? 'Adding…' : 'Add'}</button>
    </form>}
    {view === 'edit' && <div className="staff-user-panel">
      <label>User to edit<select value={selectedId} onChange={event => setSelectedId(event.target.value)}>
        <option value="">Select a user</option>
        {staff.map(user => <option key={user.id} value={user.id}>{user.username}{user.isCurrent ? ' (you)' : ''}</option>)}
      </select></label>
      {selected && <form key={selected.id} onSubmit={event => submit(event, 'edit')}>
        <fieldset className="form-grid" disabled={pending}>
          <UsernameField username={selected.username} />
          <label>New password (optional)<input name="newPassword" type="password" autoComplete="new-password"
            minLength={passwordMin} maxLength={72} /></label>
          <CurrentPassword />
        </fieldset>
        <button className="button primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</button>
      </form>}
    </div>}
  </section>
}

function CurrentPassword() {
  return <label>Your current password<input name="currentPassword" type="password" autoComplete="current-password"
    required maxLength={72} /></label>
}
