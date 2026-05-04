import { useEffect, useMemo, useState } from 'react'
import {
  clearToken,
  getBills,
  getCurrentUser,
  getToken,
  login,
  runAssistantCommand,
  saveToken,
  searchBills,
} from './api/billingApi'
import ApiTester from './components/ApiTester'
import './App.css'

function currency(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount)
}

const emptyDraft = {
  id: 'INV-0000',
  customer: 'New Customer',
  description: 'Bill draft will appear here',
  amount: 0,
  date: '--',
  status: 'Draft',
}

const quickPrompts = [
  'Create a bill for Aarav Sharma for AC servicing worth 4800',
  'Fetch the old bill for Meera Iyer from 15 Apr 2026',
  'Prepare an invoice for spare parts and labour amount 9125',
]

function LoginScreen({ onLoginSuccess, onOpenTester }) {
  const [email, setEmail] = useState('owner@billingsoftware.com')
  const [password, setPassword] = useState('ChangeMe123!')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')

    try {
      const response = await login(email, password)
      saveToken(response.token)
      onLoginSuccess(response.user)
    } catch (loginError) {
      setError(loginError.message || 'Unable to sign in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-shell">
      <section className="login-card">
        <div className="login-copy">
          <p className="eyebrow">Subscriber access</p>
          <h1>Login for the customer who purchased the subscription.</h1>
          <p>
            This screen issues a JWT from the backend. After login, every billing request is sent
            with the token so the API can verify the subscribed account before returning data.
          </p>
        </div>

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="email">Subscription email</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="owner@billingsoftware.com"
          />

          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Enter your password"
          />

          {error ? <p className="error-banner compact">{error}</p> : null}

          <button type="submit" disabled={submitting}>
            {submitting ? 'Signing in...' : 'Login to dashboard'}
          </button>

          <div className="login-help">
            <strong>Default demo credentials</strong>
            <span>Email: owner@billingsoftware.com</span>
            <span>Password: ChangeMe123!</span>
            <span>Update these in backend `application.properties` before production use.</span>
          </div>

          <button type="button" className="secondary-button" onClick={onOpenTester}>
            Open API Tester (no login required)
          </button>
        </form>
      </section>
    </div>
  )
}

function Dashboard({ user, onLogout, initialTab = 'workspace' }) {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [prompt, setPrompt] = useState(
    'Create a bill for Aarav Sharma for AC servicing worth 4800',
  )
  const [search, setSearch] = useState('')
  const [draft, setDraft] = useState(emptyDraft)
  const [bills, setBills] = useState([])
  const [loadingBills, setLoadingBills] = useState(true)
  const [draftLoading, setDraftLoading] = useState(false)
  const [error, setError] = useState('')

  const totalValue = useMemo(() => {
    return bills.reduce((sum, bill) => sum + Number(bill.amount || 0), 0)
  }, [bills])

  useEffect(() => {
    let active = true

    async function loadBills() {
      setLoadingBills(true)
      setError('')

      try {
        const data = await getBills()
        if (active) {
          setBills(data)
        }
      } catch (fetchError) {
        if (active) {
          setError(fetchError.message || 'Unable to load bills from the API.')
        }
      } finally {
        if (active) {
          setLoadingBills(false)
        }
      }
    }

    loadBills()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    const delay = setTimeout(async () => {
      try {
        if (!search.trim()) {
          const data = await getBills()
          if (active) {
            setBills(data)
          }
          return
        }

        const data = await searchBills(search.trim())
        if (active) {
          setBills(data)
        }
      } catch (fetchError) {
        if (active) {
          setError(fetchError.message || 'Search request failed.')
        }
      }
    }, 250)

    return () => {
      active = false
      clearTimeout(delay)
    }
  }, [search])

  async function handleGenerate(event) {
    event.preventDefault()
    setDraftLoading(true)
    setError('')

    try {
      const result = await runAssistantCommand(prompt)
      if (result.action === 'search') {
        setBills(result.bills ?? [])
        setDraft(emptyDraft)
      } else {
        setDraft(result.bill ?? emptyDraft)
        if (result.bill) {
          setBills((current) => [result.bill, ...current])
        }
      }
    } catch (fetchError) {
      setError(fetchError.message || 'Unable to process the bill prompt.')
    } finally {
      setDraftLoading(false)
    }
  }

  async function applyPrompt(value) {
    setPrompt(value)
    setDraftLoading(true)
    setError('')

    try {
      const result = await runAssistantCommand(value)
      if (result.action === 'search') {
        setBills(result.bills ?? [])
        setDraft(emptyDraft)
      } else {
        setDraft(result.bill ?? emptyDraft)
        if (result.bill) {
          setBills((current) => [result.bill, ...current])
        }
      }
    } catch (fetchError) {
      setError(fetchError.message || 'Unable to process the bill prompt.')
    } finally {
      setDraftLoading(false)
    }
  }

  function handleLogout() {
    clearToken()
    onLogout()
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Billing Software Frontend</p>
          <h1>Secure billing workspace for the subscribed account.</h1>
          <p className="muted topbar-copy">
            Logged in as <strong>{user.name}</strong> using subscription <strong>{user.subscriptionPlan}</strong>.
          </p>
        </div>
        <div className="topbar-actions">
          <div className="topbar-stats">
            <article>
              <span>Invoices stored</span>
              <strong>{loadingBills ? '...' : bills.length}</strong>
            </article>
            <article>
              <span>Total value</span>
              <strong>{loadingBills ? '...' : currency(totalValue)}</strong>
            </article>
          </div>
          <button type="button" className="secondary-button" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </header>

      <nav className="primary-tabs">
        <button
          type="button"
          className={`primary-tab ${activeTab === 'workspace' ? 'active' : ''}`}
          onClick={() => setActiveTab('workspace')}
        >
          Workspace
        </button>
        <button
          type="button"
          className={`primary-tab ${activeTab === 'api' ? 'active' : ''}`}
          onClick={() => setActiveTab('api')}
        >
          API Tester
        </button>
      </nav>

      {activeTab === 'api' ? <ApiTester /> : null}

      {activeTab === 'workspace' ? (
        <>
      <main className="layout">
        <section className="panel hero-panel">
          <div className="hero-copy">
            <p className="section-label">JWT-protected workspace</p>
            <h2>Write one sentence and generate a bill draft.</h2>
            <p className="muted">
              This dashboard only opens after the backend signs a JWT. Every billing request uses
              the bearer token, and the API verifies that the token belongs to the subscribed owner.
            </p>
          </div>

          <form className="composer" onSubmit={handleGenerate}>
            <label htmlFor="billPrompt">Describe the bill</label>
            <textarea
              id="billPrompt"
              rows="4"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Create a bill for John for plumbing service worth 3500"
            />
            <div className="composer-actions">
              <button type="submit" disabled={draftLoading}>
                {draftLoading ? 'Generating...' : 'Generate draft'}
              </button>
              <span>Protected endpoints: `POST /v1/api/auth/login`, `GET /v1/api/auth/me`, and billing APIs with Bearer JWT.</span>
            </div>
          </form>

          <div className="quick-prompts">
            {quickPrompts.map((item) => (
              <button key={item} type="button" onClick={() => applyPrompt(item)}>
                {item}
              </button>
            ))}
          </div>
        </section>

        <aside className="panel draft-panel">
          <p className="section-label">Bill draft</p>
          <div className="invoice-card">
            <div className="invoice-head">
              <div>
                <span>Invoice</span>
                <strong>{draft.id}</strong>
              </div>
              <span className={`status status-${draft.status.toLowerCase()}`}>
                {draft.status}
              </span>
            </div>

            <dl>
              <div>
                <dt>Customer</dt>
                <dd>{draft.customer}</dd>
              </div>
              <div>
                <dt>Description</dt>
                <dd>{draft.description}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{draft.date}</dd>
              </div>
              <div>
                <dt>Amount</dt>
                <dd>{currency(draft.amount)}</dd>
              </div>
            </dl>
          </div>

          <div className="assistant-note">
            <strong>Subscriber session verified</strong>
            <p>
              If a token is missing, expired, or belongs to the wrong account, the backend now
              returns `401 Unauthorized` instead of serving billing data.
            </p>
          </div>
        </aside>
      </main>

      <section className="workspace-grid">
        <article className="panel">
          <div className="section-head">
            <div>
              <p className="section-label">Older bills</p>
              <h3>Search previous invoices in plain language.</h3>
            </div>
            <span className="chip">{bills.length} matches</span>
          </div>

          <label className="search-label" htmlFor="searchBills">
            Search by bill number, customer, date, or status
          </label>
          <input
            id="searchBills"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Try: Meera, paid, INV-2048, 15 Apr 2026"
          />

          {error ? <p className="error-banner">{error}</p> : null}

          <div className="bill-list">
            {!loadingBills && bills.length === 0 ? (
              <p className="empty-state">No bills found.</p>
            ) : null}

            {bills.map((bill) => (
              <article key={bill.id} className="bill-row">
                <div>
                  <strong>{bill.customer}</strong>
                  <p>
                    {bill.id} | {bill.description}
                  </p>
                </div>
                <div className="bill-meta">
                  <span>{bill.date}</span>
                  <strong>{currency(bill.amount)}</strong>
                  <span className={`status status-${String(bill.status).toLowerCase()}`}>
                    {bill.status}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </article>

        <article className="panel feature-panel">
          <p className="section-label">Security flow</p>
          <h3>What changed in this version</h3>
          <ul>
            <li>Subscriber login screen for the account owner</li>
            <li>JWT token issued by the backend after credential verification</li>
            <li>Bearer token attached to protected billing API requests</li>
            <li>Automatic rejection of invalid or expired tokens on the server</li>
            <li>Built-in API Tester tab for hitting every endpoint</li>
          </ul>
        </article>
      </section>
        </>
      ) : null}
    </div>
  )
}

function StandaloneApiTester({ onBack }) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Public API Tester</p>
          <h1>Hit any endpoint without logging in.</h1>
          <p className="muted topbar-copy">
            Use the Auth &gt; Login request to get a JWT - it is captured automatically and
            attached to subsequent requests.
          </p>
        </div>
        <div className="topbar-actions">
          <button type="button" className="secondary-button" onClick={onBack}>
            Back to login
          </button>
        </div>
      </header>
      <ApiTester />
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [showTesterAnonymously, setShowTesterAnonymously] = useState(false)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      if (!getToken()) {
        if (active) {
          setCheckingSession(false)
        }
        return
      }

      try {
        const sessionUser = await getCurrentUser()
        if (active) {
          setUser(sessionUser)
        }
      } catch {
        clearToken()
      } finally {
        if (active) {
          setCheckingSession(false)
        }
      }
    }

    restoreSession()

    return () => {
      active = false
    }
  }, [])

  if (checkingSession) {
    return (
      <div className="login-shell">
        <section className="login-card loading-card">
          <p className="eyebrow">Session check</p>
          <h1>Verifying your subscriber session...</h1>
        </section>
      </div>
    )
  }

  if (!user) {
    if (showTesterAnonymously) {
      return <StandaloneApiTester onBack={() => setShowTesterAnonymously(false)} />
    }
    return (
      <LoginScreen
        onLoginSuccess={setUser}
        onOpenTester={() => setShowTesterAnonymously(true)}
      />
    )
  }

  return <Dashboard user={user} onLogout={() => setUser(null)} />
}

export default App
