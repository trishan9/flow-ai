const API_BASE = process.env.API_URL ?? "http://localhost:8000"

type FetchOptions = RequestInit & {
  next?: { revalidate?: number; tags?: string[] }
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
    this.name = "ApiError"
  }
}

export async function apiFetch<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const url = `${API_BASE}${path}`

  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    ...options,
  })

  if (!res.ok) {
    const body = await res.text().catch(() => res.statusText)
    throw new ApiError(res.status, body)
  }

  return res.json() as Promise<T>
}
