import { useEffect, useMemo, useState } from 'react'
import {
  API_BASE,
  clearToken,
  getToken,
  rawRequest,
  saveToken,
} from '../api/billingApi'
import './ApiTester.css'

const ENDPOINTS = [
  {
    id: 'auth-login',
    group: 'Auth',
    method: 'POST',
    path: '/auth/login',
    summary: 'Authenticate the subscription owner and receive a JWT.',
    auth: false,
    pathParams: [],
    queryParams: [],
    body: JSON.stringify(
      { email: 'owner@billingsoftware.com', password: 'ChangeMe123!' },
      null,
      2,
    ),
    captureToken: true,
  },
  {
    id: 'auth-me',
    group: 'Auth',
    method: 'GET',
    path: '/auth/me',
    summary: 'Return the user attached to the current bearer token.',
    auth: true,
    pathParams: [],
    queryParams: [],
    body: '',
  },
  {
    id: 'health',
    group: 'Billing',
    method: 'GET',
    path: '/health',
    summary: 'Public health check. Does not require a JWT.',
    auth: false,
    pathParams: [],
    queryParams: [],
    body: '',
  },
  {
    id: 'bills-list',
    group: 'Billing',
    method: 'GET',
    path: '/bills',
    summary: 'List every bill stored for the subscribed account.',
    auth: true,
    pathParams: [],
    queryParams: [],
    body: '',
  },
  {
    id: 'bills-byid',
    group: 'Billing',
    method: 'GET',
    path: '/bills/{id}',
    summary: 'Fetch a single bill by its ID. 404 if missing.',
    auth: true,
    pathParams: [{ name: 'id', value: 'INV-2048', placeholder: 'INV-2048' }],
    queryParams: [],
    body: '',
  },
  {
    id: 'bills-search',
    group: 'Billing',
    method: 'GET',
    path: '/bills/search',
    summary: 'Search bills by ID, customer, description, date or status.',
    auth: true,
    pathParams: [],
    queryParams: [{ name: 'q', value: 'Aarav', placeholder: 'search text' }],
    body: '',
  },
  {
    id: 'bills-parse',
    group: 'Billing',
    method: 'POST',
    path: '/bills/parse',
    summary: 'Parse a natural language prompt into a draft bill (no save).',
    auth: true,
    pathParams: [],
    queryParams: [],
    body: JSON.stringify(
      { prompt: 'Create a bill for John for plumbing service worth 3500' },
      null,
      2,
    ),
  },
  {
    id: 'bills-create',
    group: 'Billing',
    method: 'POST',
    path: '/bills',
    summary: 'Create and persist a new bill from a prompt.',
    auth: true,
    pathParams: [],
    queryParams: [],
    body: JSON.stringify(
      { prompt: 'Create a bill for Aarav Sharma for AC servicing worth 4800' },
      null,
      2,
    ),
  },
  {
    id: 'assistant-command',
    group: 'Billing',
    method: 'POST',
    path: '/assistant/command',
    summary: 'Run an assistant command - either creates a bill or searches.',
    auth: true,
    pathParams: [],
    queryParams: [],
    body: JSON.stringify(
      { prompt: 'Fetch the old bill for Meera Iyer from 15 Apr 2026' },
      null,
      2,
    ),
  },
]

function methodColor(method) {
  switch (method) {
    case 'GET':
      return 'method-get'
    case 'POST':
      return 'method-post'
    case 'PUT':
      return 'method-put'
    case 'DELETE':
      return 'method-delete'
    default:
      return 'method-other'
  }
}

function statusClass(status) {
  if (status === 0) return 'status-pill status-error'
  if (status >= 200 && status < 300) return 'status-pill status-ok'
  if (status >= 300 && status < 400) return 'status-pill status-redirect'
  if (status >= 400 && status < 500) return 'status-pill status-client'
  return 'status-pill status-server'
}

function buildEndpointState(definition) {
  return {
    pathParams: definition.pathParams.map((param) => ({ ...param })),
    queryParams: definition.queryParams.map((param) => ({ ...param })),
    body: definition.body ?? '',
    headers: [],
    overrideAuth: definition.auth,
  }
}

function resolvePath(template, params) {
  return params.reduce(
    (acc, param) => acc.replaceAll(`{${param.name}}`, encodeURIComponent(param.value || '')),
    template,
  )
}

function renderResponseBody(response) {
  if (response.responseBody === '' || response.responseBody === null || response.responseBody === undefined) {
    return <p className="muted">No response body.</p>
  }
  if (response.isJson) {
    return <pre className="code-block">{JSON.stringify(response.responseBody, null, 2)}</pre>
  }
  return <pre className="code-block">{String(response.responseBody)}</pre>
}

export default function ApiTester() {
  const [selectedId, setSelectedId] = useState(ENDPOINTS[0].id)
  const [endpointState, setEndpointState] = useState(() => {
    const state = {}
    for (const endpoint of ENDPOINTS) {
      state[endpoint.id] = buildEndpointState(endpoint)
    }
    return state
  })
  const [response, setResponse] = useState(null)
  const [sending, setSending] = useState(false)
  const [activeReqTab, setActiveReqTab] = useState('body')
  const [activeResTab, setActiveResTab] = useState('body')
  const [token, setToken] = useState(getToken() ?? '')

  useEffect(() => {
    const handler = () => setToken(getToken() ?? '')
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  }, [])

  const definition = useMemo(
    () => ENDPOINTS.find((endpoint) => endpoint.id === selectedId),
    [selectedId],
  )
  const state = endpointState[selectedId]

  const groupedEndpoints = useMemo(() => {
    const groups = new Map()
    for (const endpoint of ENDPOINTS) {
      if (!groups.has(endpoint.group)) {
        groups.set(endpoint.group, [])
      }
      groups.get(endpoint.group).push(endpoint)
    }
    return Array.from(groups.entries())
  }, [])

  const previewUrl = useMemo(() => {
    const resolved = resolvePath(definition.path, state.pathParams)
    const queryString = state.queryParams
      .filter((param) => param.value !== '' && param.value !== undefined)
      .map((param) => `${encodeURIComponent(param.name)}=${encodeURIComponent(param.value)}`)
      .join('&')
    return `${API_BASE}${resolved}${queryString ? `?${queryString}` : ''}`
  }, [definition, state.pathParams, state.queryParams])

  function updateState(patch) {
    setEndpointState((current) => ({
      ...current,
      [selectedId]: { ...current[selectedId], ...patch },
    }))
  }

  function updatePathParam(index, value) {
    const next = [...state.pathParams]
    next[index] = { ...next[index], value }
    updateState({ pathParams: next })
  }

  function updateQueryParam(index, key, value) {
    const next = [...state.queryParams]
    next[index] = { ...next[index], [key]: value }
    updateState({ queryParams: next })
  }

  function addQueryParam() {
    updateState({
      queryParams: [...state.queryParams, { name: '', value: '', placeholder: '' }],
    })
  }

  function removeQueryParam(index) {
    const next = [...state.queryParams]
    next.splice(index, 1)
    updateState({ queryParams: next })
  }

  function updateHeader(index, key, value) {
    const next = [...state.headers]
    next[index] = { ...next[index], [key]: value }
    updateState({ headers: next })
  }

  function addHeader() {
    updateState({ headers: [...state.headers, { name: '', value: '' }] })
  }

  function removeHeader(index) {
    const next = [...state.headers]
    next.splice(index, 1)
    updateState({ headers: next })
  }

  async function handleSend() {
    setSending(true)
    setResponse(null)

    const resolvedPath = resolvePath(definition.path, state.pathParams)
    const queryObject = {}
    for (const param of state.queryParams) {
      if (param.name) {
        queryObject[param.name] = param.value
      }
    }
    const headerObject = {}
    for (const header of state.headers) {
      if (header.name) {
        headerObject[header.name] = header.value
      }
    }

    let body = state.body || null
    if (body && (definition.method === 'POST' || definition.method === 'PUT')) {
      try {
        body = JSON.stringify(JSON.parse(body))
      } catch {
        // send as-is; the server response will explain the parse error.
      }
    }

    const result = await rawRequest({
      method: definition.method,
      path: resolvedPath,
      query: queryObject,
      headers: headerObject,
      body,
      useAuth: state.overrideAuth,
    })

    if (definition.captureToken && result.ok && result.isJson && result.responseBody?.token) {
      saveToken(result.responseBody.token)
      setToken(result.responseBody.token)
    }

    setResponse(result)
    setActiveResTab('body')
    setSending(false)
  }

  function handleClearToken() {
    clearToken()
    setToken('')
  }

  function handleResetEndpoint() {
    setEndpointState((current) => ({
      ...current,
      [selectedId]: buildEndpointState(definition),
    }))
    setResponse(null)
  }

  const showBody = definition.method === 'POST' || definition.method === 'PUT'

  return (
    <section className="api-tester">
      <header className="api-toolbar">
        <div>
          <p className="eyebrow">API Tester</p>
          <h2>Try every endpoint without leaving the browser.</h2>
          <p className="muted">
            Base URL: <code>{API_BASE}</code> &middot; The bearer token is reused from your
            current login.
          </p>
        </div>
        <div className="token-card">
          <span className="token-label">JWT bearer token</span>
          <code className="token-value">{token ? `${token.slice(0, 28)}...` : 'No token saved'}</code>
          <div className="token-actions">
            <button
              type="button"
              className="secondary-button small"
              onClick={() => {
                setSelectedId('auth-login')
                setActiveReqTab('body')
              }}
            >
              Quick login
            </button>
            <button
              type="button"
              className="secondary-button small"
              onClick={handleClearToken}
              disabled={!token}
            >
              Clear token
            </button>
          </div>
        </div>
      </header>

      <div className="api-layout">
        <aside className="endpoint-list">
          {groupedEndpoints.map(([group, items]) => (
            <div key={group} className="endpoint-group">
              <p className="endpoint-group-title">{group}</p>
              {items.map((endpoint) => (
                <button
                  key={endpoint.id}
                  type="button"
                  className={`endpoint-item ${endpoint.id === selectedId ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedId(endpoint.id)
                    setResponse(null)
                  }}
                >
                  <span className={`method-pill ${methodColor(endpoint.method)}`}>
                    {endpoint.method}
                  </span>
                  <span className="endpoint-path">{endpoint.path}</span>
                </button>
              ))}
            </div>
          ))}
        </aside>

        <div className="endpoint-panel">
          <div className="endpoint-header">
            <span className={`method-pill ${methodColor(definition.method)}`}>
              {definition.method}
            </span>
            <code className="endpoint-url">{previewUrl}</code>
            <div className="endpoint-actions">
              <label className="auth-toggle">
                <input
                  type="checkbox"
                  checked={state.overrideAuth}
                  onChange={(event) => updateState({ overrideAuth: event.target.checked })}
                />
                Send bearer token
              </label>
              <button type="button" className="secondary-button small" onClick={handleResetEndpoint}>
                Reset
              </button>
              <button type="button" onClick={handleSend} disabled={sending}>
                {sending ? 'Sending...' : 'Send request'}
              </button>
            </div>
          </div>
          <p className="endpoint-summary">{definition.summary}</p>

          <div className="tabs">
            {state.pathParams.length > 0 ? (
              <button
                type="button"
                className={`tab ${activeReqTab === 'path' ? 'active' : ''}`}
                onClick={() => setActiveReqTab('path')}
              >
                Path params
              </button>
            ) : null}
            <button
              type="button"
              className={`tab ${activeReqTab === 'query' ? 'active' : ''}`}
              onClick={() => setActiveReqTab('query')}
            >
              Query ({state.queryParams.length})
            </button>
            <button
              type="button"
              className={`tab ${activeReqTab === 'headers' ? 'active' : ''}`}
              onClick={() => setActiveReqTab('headers')}
            >
              Headers ({state.headers.length})
            </button>
            {showBody ? (
              <button
                type="button"
                className={`tab ${activeReqTab === 'body' ? 'active' : ''}`}
                onClick={() => setActiveReqTab('body')}
              >
                Body
              </button>
            ) : null}
          </div>

          <div className="tab-panel">
            {activeReqTab === 'path' && state.pathParams.length > 0 ? (
              <div className="kv-grid">
                {state.pathParams.map((param, index) => (
                  <div key={param.name} className="kv-row">
                    <input
                      type="text"
                      value={param.name}
                      readOnly
                      className="kv-input kv-key"
                    />
                    <input
                      type="text"
                      value={param.value}
                      placeholder={param.placeholder}
                      onChange={(event) => updatePathParam(index, event.target.value)}
                      className="kv-input"
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {activeReqTab === 'query' ? (
              <div className="kv-grid">
                {state.queryParams.map((param, index) => (
                  <div key={index} className="kv-row">
                    <input
                      type="text"
                      value={param.name}
                      placeholder="name"
                      onChange={(event) => updateQueryParam(index, 'name', event.target.value)}
                      className="kv-input kv-key"
                    />
                    <input
                      type="text"
                      value={param.value}
                      placeholder={param.placeholder || 'value'}
                      onChange={(event) => updateQueryParam(index, 'value', event.target.value)}
                      className="kv-input"
                    />
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => removeQueryParam(index)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button type="button" className="secondary-button small" onClick={addQueryParam}>
                  + Add query parameter
                </button>
              </div>
            ) : null}

            {activeReqTab === 'headers' ? (
              <div className="kv-grid">
                <p className="muted small">
                  <code>Authorization</code> and <code>Content-Type</code> are added automatically.
                  Use this to override or add custom headers.
                </p>
                {state.headers.map((header, index) => (
                  <div key={index} className="kv-row">
                    <input
                      type="text"
                      value={header.name}
                      placeholder="Header name"
                      onChange={(event) => updateHeader(index, 'name', event.target.value)}
                      className="kv-input kv-key"
                    />
                    <input
                      type="text"
                      value={header.value}
                      placeholder="Header value"
                      onChange={(event) => updateHeader(index, 'value', event.target.value)}
                      className="kv-input"
                    />
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => removeHeader(index)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <button type="button" className="secondary-button small" onClick={addHeader}>
                  + Add header
                </button>
              </div>
            ) : null}

            {activeReqTab === 'body' && showBody ? (
              <div className="body-editor">
                <p className="muted small">JSON body sent with the request.</p>
                <textarea
                  rows="10"
                  value={state.body}
                  onChange={(event) => updateState({ body: event.target.value })}
                  spellCheck={false}
                />
              </div>
            ) : null}
          </div>

          <div className="response-panel">
            <div className="response-header">
              <h3>Response</h3>
              {response ? (
                <div className="response-meta">
                  <span className={statusClass(response.status)}>
                    {response.status === 0
                      ? 'Network error'
                      : `${response.status} ${response.statusText}`}
                  </span>
                  <span className="meta-chip">{response.durationMs} ms</span>
                  <span className="meta-chip">{response.method}</span>
                </div>
              ) : null}
            </div>

            {!response ? (
              <p className="empty-state">Send a request to see the response here.</p>
            ) : (
              <>
                <div className="tabs">
                  <button
                    type="button"
                    className={`tab ${activeResTab === 'body' ? 'active' : ''}`}
                    onClick={() => setActiveResTab('body')}
                  >
                    Body
                  </button>
                  <button
                    type="button"
                    className={`tab ${activeResTab === 'headers' ? 'active' : ''}`}
                    onClick={() => setActiveResTab('headers')}
                  >
                    Headers ({Object.keys(response.responseHeaders).length})
                  </button>
                  <button
                    type="button"
                    className={`tab ${activeResTab === 'request' ? 'active' : ''}`}
                    onClick={() => setActiveResTab('request')}
                  >
                    Request
                  </button>
                </div>

                <div className="tab-panel">
                  {activeResTab === 'body' ? renderResponseBody(response) : null}

                  {activeResTab === 'headers' ? (
                    <pre className="code-block">
                      {Object.entries(response.responseHeaders)
                        .map(([key, value]) => `${key}: ${value}`)
                        .join('\n') || '(no headers)'}
                    </pre>
                  ) : null}

                  {activeResTab === 'request' ? (
                    <div className="request-recap">
                      <p>
                        <strong>{response.method}</strong> <code>{response.url}</code>
                      </p>
                      <h4>Headers</h4>
                      <pre className="code-block">
                        {Object.entries(response.requestHeaders)
                          .map(([key, value]) => `${key}: ${value}`)
                          .join('\n') || '(none)'}
                      </pre>
                      {response.requestBody ? (
                        <>
                          <h4>Body</h4>
                          <pre className="code-block">{response.requestBody}</pre>
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
