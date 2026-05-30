'use client'

// Plan-gated features. Capability flags come from the backend plan catalog
// (app/services/billing/plans.py → Plan.caps), so what's locked is driven by the
// workspace's real plan - never hard-coded in the UI.
//
// Locked features stay visible but blurred behind a lock + upgrade CTA, so the
// value is obvious and the upgrade path is one click away.

import React from 'react'
import { useRouter } from 'next/navigation'
import { Icon, Badge } from '@/components/flowai/primitives'
import { useWorkspace } from '@/contexts/workspace-context'
import { getBillingOverview, getPlans, type Plan } from '@/lib/api/billing'

interface CapState { loading: boolean; plan: string; planName: string; caps: string[]; plans: Plan[] }

// Module-level cache so several gated components on a page don't each refetch
// (billing/overview is a ~550ms round trip).
const cache = new Map<string, CapState>()
const inflight = new Map<string, Promise<CapState>>()

async function loadCaps(wsId: string): Promise<CapState> {
  const [overview, plans] = await Promise.all([getBillingOverview(wsId), getPlans()])
  const plan = plans.find(p => p.id === overview.plan)
  return {
    loading: false,
    plan: overview.plan,
    planName: overview.plan_name,
    caps: plan?.caps ?? [],
    plans,
  }
}

/** Whether the workspace's plan includes `cap` (e.g. 'files_sync'). */
export function usePlanCap(cap: string) {
  const wsId = useWorkspace().activeWorkspace?.id
  const [state, setState] = React.useState<CapState>(
    () => (wsId && cache.get(wsId)) || { loading: true, plan: '', planName: '', caps: [], plans: [] },
  )

  React.useEffect(() => {
    if (!wsId) return
    const hit = cache.get(wsId)
    if (hit) { setState(hit); return }
    let alive = true
    let p = inflight.get(wsId)
    if (!p) { p = loadCaps(wsId); inflight.set(wsId, p) }
    p.then(next => {
      cache.set(wsId, next)
      inflight.delete(wsId)
      if (alive) setState(next)
    }).catch(() => {
      inflight.delete(wsId)
      if (alive) setState(s => ({ ...s, loading: false }))
    })
    return () => { alive = false }
  }, [wsId])

  // The lowest plan that unlocks this capability - what we tell the user to buy.
  const requiredPlan = state.plans.find(p => p.caps.includes(cap))
  return {
    loading: state.loading,
    allowed: state.caps.includes(cap),
    planName: state.planName,
    requiredPlanName: requiredPlan?.name ?? 'Pro',
  }
}

/** Clear the cache after a plan change so gates re-evaluate immediately. */
export function invalidatePlanCaps(wsId?: string) {
  if (wsId) { cache.delete(wsId); inflight.delete(wsId) } else { cache.clear(); inflight.clear() }
}

/**
 * Renders `children` blurred and non-interactive behind a lock + upgrade CTA.
 * The preview stays on screen so the user sees exactly what they'd unlock.
 */
export function LockedOverlay({
  title, description, requiredPlanName = 'Pro', children,
}: {
  title: string
  description: string
  requiredPlanName?: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const wsId = useWorkspace().activeWorkspace?.id

  return (
    <div style={{ position: 'relative', minHeight: 260 }}>
      {/* Preview - blurred, dimmed and fully inert (not tabbable). */}
      <div aria-hidden style={{ filter: 'blur(5px)', opacity: 0.5, pointerEvents: 'none', userSelect: 'none' }}>
        {children}
      </div>

      <div style={{
        position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 24, background: 'color-mix(in oklch, var(--surface) 55%, transparent)',
      }}>
        <div className="card" style={{ padding: 28, maxWidth: 420, textAlign: 'center', boxShadow: 'var(--shadow-lg, 0 12px 32px rgba(11,20,16,0.14))' }}>
          <div style={{
            width: 52, height: 52, borderRadius: 14, background: 'var(--ai-grad)', color: 'white',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 12,
          }}>
            <Icon name="lock" size={22} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <Badge kind="ai">{requiredPlanName} feature</Badge>
          </div>
          <div style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>{title}</div>
          <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6, lineHeight: 1.55 }}>{description}</div>
          <button className="btn btn-ai" style={{ marginTop: 16, width: '100%', justifyContent: 'center', height: 38 }}
            onClick={() => router.push(`/w/${wsId}/billing`)}>
            <Icon name="bolt" size={13} /> Upgrade to {requiredPlanName}
          </button>
          <button className="btn btn-ghost btn-sm" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }}
            onClick={() => router.push(`/w/${wsId}/billing?tab=credits`)}>
            Compare plans
          </button>
        </div>
      </div>
    </div>
  )
}
