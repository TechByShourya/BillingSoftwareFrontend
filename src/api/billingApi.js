export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/v1/api'
const TOKEN_KEY = 'billing_software_jwt'

function getStoredToken() {
  return window.localStorage.getItem(TOKEN_KEY)
}

function setStoredToken(token) {
  window.localStorage.setItem(TOKEN_KEY, token)
}

function clearStoredToken() {
  window.localStorage.removeItem(TOKEN_KEY)
}

/**
 * Low-level request used by the API tester. Returns full response
 * metadata (status, headers, body, duration) without throwing on
 * non-2xx responses so the tester can surface every result.
 */
export async function rawRequest({
  method = 'GET',
  path = '/',
  query = {},
  headers = {},
  body = null,
  useAuth = true,
} = {}) {
  const queryString = Object.entries(query)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&')

  const url = `${API_BASE}${path}${queryString ? `?${queryString}` : ''}`

  const finalHeaders = { ...headers }
  const token = getStoredToken()
  if (useAuth && token && !finalHeaders.Authorization) {
    finalHeaders.Authorization = `Bearer ${token}`
  }

  const hasBody = body !== null && body !== undefined && body !== ''
  if (hasBody && !finalHeaders['Content-Type']) {
    finalHeaders['Content-Type'] = 'application/json'
  }

  const start = performance.now()
  let response
  let networkError = null

  try {
    response = await fetch(url, {
      method,
      headers: finalHeaders,
      body: hasBody ? body : undefined,
    })
  } catch (error) {
    networkError = error
  }

  const durationMs = Math.round(performance.now() - start)

  if (networkError) {
    return {
      ok: false,
      status: 0,
      statusText: 'Network error',
      url,
      method,
      durationMs,
      requestHeaders: finalHeaders,
      requestBody: hasBody ? body : null,
      responseHeaders: {},
      responseBody: networkError.message,
      isJson: false,
    }
  }

  const responseHeaders = {}
  response.headers.forEach((value, key) => {
    responseHeaders[key] = value
  })

  const text = await response.text()
  let parsed = text
  let isJson = false
  if (text) {
    try {
      parsed = JSON.parse(text)
      isJson = true
    } catch {
      parsed = text
    }
  }

  return {
    ok: response.ok,
    status: response.status,
    statusText: response.statusText,
    url,
    method,
    durationMs,
    requestHeaders: finalHeaders,
    requestBody: hasBody ? body : null,
    responseHeaders,
    responseBody: parsed,
    isJson,
  }
}

async function request(path, options = {}) {
  const token = getStoredToken()
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  if (!response.ok) {
    let message = `Request failed with ${response.status}`

    try {
      const errorBody = await response.json()
      message = errorBody.message || errorBody.error || message
    } catch {
      const fallbackText = await response.text()
      if (fallbackText) {
        message = fallbackText
      }
    }

    if (response.status === 401) {
      clearStoredToken()
    }

    throw new Error(message)
  }

  if (response.status === 204) {
    return null
  }

  return response.json()
}

export function getToken() {
  return getStoredToken()
}

export function saveToken(token) {
  setStoredToken(token)
}

export function clearToken() {
  clearStoredToken()
}

export function login(email, password) {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export function getCurrentUser() {
  return request('/auth/me')
}

export function getHealth() {
  return request('/health')
}

export function getBills() {
  return request('/bills')
}

export function getBillById(id) {
  return request(`/bills/${encodeURIComponent(id)}`)
}

export function searchBills(query) {
  const params = new URLSearchParams({ q: query })
  return request(`/bills/search?${params.toString()}`)
}

export function parseBill(prompt) {
  return request('/bills/parse', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  })
}

export function createBill(prompt) {
  return request('/bills', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  })
}

export function runAssistantCommand(prompt) {
  return request('/assistant/command', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  })
}
