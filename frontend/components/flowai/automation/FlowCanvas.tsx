'use client'

// Workflow canvas built on React Flow (@xyflow/react) - the library n8n-style
// editors standardise on. It replaces the hand-rolled pan/zoom canvas and gives
// us real edge routing, connect-by-drag, selection, minimap and controls.
//
// IMPORTANT: the persisted workflow shape is unchanged - nodes stay
// { id, type, x, y, sub, data } and edges stay { from, to }, because the backend
// runner reads exactly that. Conversion to/from React Flow happens here only.

import React from 'react'
import {
  ReactFlow, Background, BackgroundVariant, Controls, MiniMap,
  addEdge, applyEdgeChanges, applyNodeChanges, Handle, Position,
  type Connection, type Edge as RFEdge, type EdgeChange, type Node as RFNode, type NodeChange, type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { Icon } from '@/components/flowai/primitives'
import { Brand } from '@/components/flowai/brand-logos'

export interface FlowNodeData { id: string; type: string; x: number; y: number; sub: string; data?: Record<string, string> }
export interface FlowEdgeData { from: string; to: string }
export type RunStatus = 'ok' | 'error' | 'skipped' | 'running'

export interface NodeTypeMeta { label: string; brand?: string; ico: string; color: string }

const STATUS_STYLE: Record<RunStatus, { ring: string; dot: string; icon: string }> = {
  ok: { ring: '#16a34a', dot: '#16a34a', icon: 'check' },
  error: { ring: '#ef4444', dot: '#ef4444', icon: 'x' },
  skipped: { ring: '#a1a1aa', dot: '#a1a1aa', icon: 'minus' },
  running: { ring: '#f59e0b', dot: '#f59e0b', icon: 'clock' },
}

// ── Custom node ──────────────────────────────────────────────────────────────
type StepNodeData = {
  meta: NodeTypeMeta
  sub: string
  status?: RunStatus
  ms?: number
}

function StepNode({ data, selected }: NodeProps) {
  const d = data as unknown as StepNodeData
  const t = d.meta
  const st = d.status ? STATUS_STYLE[d.status] : null
  const border = selected ? t.color : st ? st.ring : 'var(--border)'
  return (
    <div style={{
      width: 190, background: 'var(--surface)', border: `2px solid ${border}`, borderRadius: 11,
      boxShadow: selected ? `0 0 0 4px color-mix(in oklch, ${t.color} 14%, transparent), var(--shadow-md)` : 'var(--shadow)',
      position: 'relative',
    }}>
      <Handle type="target" position={Position.Left} style={{ width: 9, height: 9, background: 'var(--surface)', border: '2px solid var(--border-strong)' }} />
      <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          {t.brand ? <Brand name={t.brand} size={18} /> : <Icon name={t.ico} size={14} style={{ color: t.color }} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.2 }}>{t.label}</div>
          <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.sub}</div>
        </div>
      </div>
      {/* Live run status from the last execution */}
      {st && (
        <span style={{
          position: 'absolute', right: -7, bottom: -7, minWidth: 18, height: 18, padding: '0 5px',
          borderRadius: 999, background: st.dot, border: '2px solid var(--surface)', color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3, fontSize: 9, fontWeight: 700,
        }}>
          {d.status === 'running'
            ? <span className="spinner" style={{ width: 8, height: 8, borderWidth: 2, borderTopColor: '#fff' }} />
            : <Icon name={st.icon} size={9} stroke={3} />}
          {d.ms != null && d.status !== 'running' && <span className="mono">{d.ms}ms</span>}
        </span>
      )}
      <Handle type="source" position={Position.Right} style={{ width: 9, height: 9, background: 'var(--surface)', border: '2px solid var(--border-strong)' }} />
    </div>
  )
}

const nodeTypes = { step: StepNode }

// ── Conversion helpers (persisted shape <-> React Flow shape) ────────────────
export const toRFNodes = (
  nodes: FlowNodeData[], meta: Record<string, NodeTypeMeta>, status: Record<string, { status: RunStatus; ms?: number }>,
): RFNode[] =>
  nodes.map(n => ({
    id: n.id,
    type: 'step',
    position: { x: n.x ?? 0, y: n.y ?? 0 },
    data: {
      meta: meta[n.type] ?? { label: n.type, ico: 'panel', color: 'var(--muted)' },
      sub: n.sub ?? '',
      status: status[n.id]?.status,
      ms: status[n.id]?.ms,
    } as unknown as Record<string, unknown>,
  }))

export const toRFEdges = (edges: FlowEdgeData[], running: boolean): RFEdge[] =>
  edges.map((e, i) => ({
    id: `e${i}-${e.from}-${e.to}`,
    source: e.from,
    target: e.to,
    animated: running,
    style: { stroke: '#d4d4d8', strokeWidth: 1.6 },
  }))

export function FlowCanvas({
  nodes, edges, meta, selected, running, runStatus,
  onSelect, onNodesPersist, onEdgesPersist, onDeleteNodes,
}: {
  nodes: FlowNodeData[]
  edges: FlowEdgeData[]
  meta: Record<string, NodeTypeMeta>
  selected: string | null
  running: boolean
  runStatus: Record<string, { status: RunStatus; ms?: number }>
  onSelect: (id: string | null) => void
  onNodesPersist: (nodes: FlowNodeData[]) => void
  onEdgesPersist: (edges: FlowEdgeData[]) => void
  onDeleteNodes: (ids: string[]) => void
}) {
  const [rfNodes, setRfNodes] = React.useState<RFNode[]>(() => toRFNodes(nodes, meta, runStatus))
  const [rfEdges, setRfEdges] = React.useState<RFEdge[]>(() => toRFEdges(edges, running))

  // Re-sync when the workflow is loaded/replaced or run status changes. Node
  // positions are owned by React Flow while dragging, so we merge rather than
  // clobber: keep RF's position if the node already exists.
  React.useEffect(() => {
    setRfNodes(prev => {
      const byId = new Map(prev.map(n => [n.id, n]))
      return toRFNodes(nodes, meta, runStatus).map(n => {
        const old = byId.get(n.id)
        return old ? { ...n, position: old.position, selected: old.selected } : n
      })
    })
  }, [nodes, meta, runStatus])

  React.useEffect(() => { setRfEdges(toRFEdges(edges, running)) }, [edges, running])

  // NB: never call the parent's setState from inside a setState updater - React
  // warns "Cannot update a component while rendering a different component".
  // Compute the next value first, then notify the parent.
  const rfNodesRef = React.useRef(rfNodes)
  const rfEdgesRef = React.useRef(rfEdges)
  React.useEffect(() => { rfNodesRef.current = rfNodes }, [rfNodes])
  React.useEffect(() => { rfEdgesRef.current = rfEdges }, [rfEdges])

  const onNodesChange = React.useCallback((changes: NodeChange[]) => {
    const next = applyNodeChanges(changes, rfNodesRef.current)
    rfNodesRef.current = next
    setRfNodes(next)
    // Persist positions once a drag finishes, in the app's own shape.
    if (changes.some(c => c.type === 'position' && c.dragging === false)) {
      onNodesPersist(next.map(n => {
        const src = nodes.find(x => x.id === n.id)
        return {
          id: n.id,
          type: src?.type ?? 'http',
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
          sub: src?.sub ?? '',
          data: src?.data,
        }
      }))
    }
  }, [nodes, onNodesPersist])

  const onEdgesChange = React.useCallback((changes: EdgeChange[]) => {
    const next = applyEdgeChanges(changes, rfEdgesRef.current)
    rfEdgesRef.current = next
    setRfEdges(next)
    if (changes.some(c => c.type === 'remove')) {
      onEdgesPersist(next.map(e => ({ from: e.source, to: e.target })))
    }
  }, [onEdgesPersist])

  const onConnect = React.useCallback((c: Connection) => {
    const next = addEdge({ ...c, animated: false, style: { stroke: '#d4d4d8', strokeWidth: 1.6 } }, rfEdgesRef.current)
    rfEdgesRef.current = next
    setRfEdges(next)
    onEdgesPersist(next.map(e => ({ from: e.source, to: e.target })))
  }, [onEdgesPersist])

  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      nodeTypes={nodeTypes}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      onNodeClick={(_e: React.MouseEvent, n: RFNode) => onSelect(n.id)}
      onPaneClick={() => onSelect(null)}
      // Deleting on the canvas (Delete/Backspace) must also drop the node from
      // the persisted workflow, or it would reappear on reload.
      onNodesDelete={(deleted: RFNode[]) => onDeleteNodes(deleted.map(n => n.id))}
      onEdgesDelete={(deleted: RFEdge[]) => {
        const gone = new Set(deleted.map(e => e.id))
        onEdgesPersist(rfEdgesRef.current.filter(e => !gone.has(e.id)).map(e => ({ from: e.source, to: e.target })))
      }}
      deleteKeyCode={['Delete', 'Backspace']}
      fitView
      fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
      proOptions={{ hideAttribution: true }}
      defaultEdgeOptions={{ style: { stroke: '#d4d4d8', strokeWidth: 1.6 } }}
      style={{ background: 'var(--surface)' }}
    >
      <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#d4d4d8" />
      <Controls showInteractive={false} />
      <MiniMap pannable zoomable nodeStrokeWidth={3} style={{ background: 'var(--surface-2)' }}
        nodeColor={(n) => ((n.data as unknown as StepNodeData)?.meta?.color) || '#a1a1aa'} />
    </ReactFlow>
  )
}
