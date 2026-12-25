import { ApiError, apiFetch } from './client'

export interface User {
  id: string
  name: string
  email: string
}

interface AuthResponse {
  user: User
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  name: string
  email: string
  password: string
}

export async function fetchCurrentUser(
  signal?: AbortSignal,
): Promise<User | null> {
  try {
    const data = await apiFetch<AuthResponse>('/api/auth/me', {
      signal,
      skipAuthRedirect: true,
    })
    return data.user
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null
    }
    throw error
  }
}

export async function loginRequest(payload: LoginPayload): Promise<User> {
  const data = await apiFetch<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: payload,
    skipAuthRedirect: true,
  })
  return data.user
}

export async function registerRequest(payload: RegisterPayload): Promise<User> {
  const data = await apiFetch<AuthResponse>('/api/auth/register', {
    method: 'POST',
    body: payload,
    skipAuthRedirect: true,
  })
  return data.user
}

export async function logoutRequest(): Promise<void> {
  await apiFetch<void>('/api/auth/logout', {
    method: 'POST',
    skipAuthRedirect: true,
  })
}
