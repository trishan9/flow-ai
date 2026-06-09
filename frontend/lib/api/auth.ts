import type { User, AuthResponse } from '@/types/auth'
import { apiClient } from '@/lib/api/http'

const SERVER_BASE = process.env.API_URL ?? 'http://localhost:8000'

// ---------------------------------------------------------------------------
// Server-side (Server Components - runs on the Node.js side, has no cookies
// forwarded automatically, so we use the full API_URL)
// ---------------------------------------------------------------------------

export async function getMe(): Promise<User | null> {
  try {
    const { cookies } = await import('next/headers')
    const cookieStore = await cookies()
    const cookieHeader = cookieStore
      .getAll()
      .map(c => `${c.name}=${c.value}`)
      .join('; ')

    const res = await fetch(`${SERVER_BASE}/api/v1/auth/me`, {
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
      },
      cache: 'no-store',
    })

    if (!res.ok) return null
    const data = await res.json()
    return data.user ?? (data as User)
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Client-side (called from 'use client' components)
// ---------------------------------------------------------------------------

export async function loginAction(email: string, password: string): Promise<AuthResponse> {
  return apiClient<AuthResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

export async function signupAction(
  email: string,
  password: string,
  name: string
): Promise<AuthResponse> {
  return apiClient<AuthResponse>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, name }),
  })
}

export async function logoutAction(): Promise<void> {
  await apiClient<{ message: string }>('/auth/logout', { method: 'POST' })
}

export async function forgotPasswordAction(email: string): Promise<{ message: string }> {
  return apiClient<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function verifyResetOtpAction(
  email: string,
  otp: string
): Promise<{ reset_token: string }> {
  return apiClient<{ reset_token: string }>('/auth/verify-reset-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  })
}

export async function resetPasswordAction(
  token: string,
  new_password: string
): Promise<{ message: string }> {
  return apiClient<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, new_password }),
  })
}

export async function verifyEmailAction(token: string): Promise<{ message: string }> {
  return apiClient<{ message: string }>('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ token }),
  })
}
