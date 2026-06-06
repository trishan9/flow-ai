import { apiFetch } from "./client"
import type { HealthResponse } from "@/types/api"

export async function getHealth(): Promise<HealthResponse | null> {
  try {
    return await apiFetch<HealthResponse>("/api/v1/health")
  } catch {
    return null
  }
}
