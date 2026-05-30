export type HealthResponse = {
  status: string
  db: string
  version: string
}

export type ApiError = {
  detail: string
}

export type PaginatedResponse<T> = {
  total: number
  skip: number
  limit: number
  items: T[]
}
