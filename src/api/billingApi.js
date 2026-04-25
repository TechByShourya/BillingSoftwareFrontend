const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/v1/api'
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

export function getBills() {
  return request('/bills')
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

export function runAssistantCommand(prompt) {
  return request('/assistant/command', {
    method: 'POST',
    body: JSON.stringify({ prompt }),
  })
}
