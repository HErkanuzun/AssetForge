// SPDX-License-Identifier: AGPL-3.0-only
import {
  addEdge,
  applyEdgeChanges,
  applyNodeChanges,
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeChange,
  type NodeChange
} from '@xyflow/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CATEGORY_META, defaultParams, NODE_DEF_MAP, NODE_DEFS, PORT_COLORS, portsCompatible, type NodeCategory } from '../../../shared/nodes'
import { PIPELINE_TEMPLATES } from '../../../shared/templates'
import { KIND_LABEL } from '../../../shared/comfyServers'
import { BUILTIN_WORKFLOWS } from '../../../shared/builtinWorkflows'
import type { ParamDef } from '../../../shared/nodes'
import type { Pipeline, PipelineEdge, PipelineNode, RemoteDevice, SettingsPublic } from '../../../shared/types'
import { REMOTE_MAX_ASSETS } from '../../../shared/remote'
import { ForgeNode, RunStateCtx, type ForgeRFNode } from '../components/ForgeNode'
import { Field, NumberInput, Select, TextArea, TextInput, Toggle, AsyncButton, jobStatusLabel } from '../components/ui'
import { useStore } from '../store'
import { Modal, confirmDialog } from '../components/overlay'
import { Icon } from '../components/icons'
import { openContextMenu, type MenuEntry } from '../components/ContextMenu'
import { RemoteDeviceLine, RemoteJobList, useRemote } from '../components/RemoteCard'
import { AgentTrust } from '../components/AgentTrust'
import { useAccount } from '../components/AccountGate'

import { L } from '../../../shared/i18n'
import { ensureNeeds } from '../needs'
import { NeedsBar } from '../components/Needs'
const nodeTypes = { forge: ForgeNode }
// Açılışta sığdırma okunur bir yakınlaştırmanın altına inmez (uzun hatta düğüm yazıları 6–7 px'e düşüyordu);
// hattın tamamı "Tümünü sığdır" ve mini haritayla görülür
const OPEN_FIT = { padding: 0.15, minZoom: 0.75, maxZoom: 1 }

const portType = (nodeType: string | undefined, port: string | null | undefined, dir: 'in' | 'out') => {
  const def = nodeType ? NODE_DEF_MAP[nodeType] : undefined
  return (dir === 'in' ? def?.inputs : def?.outputs)?.find((p) => p.id === port)?.type
}

const toRF = (n: PipelineNode): ForgeRFNode => ({ id: n.id, type: 'forge', position: n.position, data: { defType: n.type, params: n.params } })

function toRFEdge(e: PipelineEdge, nodes: PipelineNode[]): Edge {
  const src = nodes.find((n) => n.id === e.source)
  const t = portType(src?.type, e.sourceHandle, 'out')
  return { ...e, animated: false, style: { stroke: t ? PORT_COLORS[t] : '#888', strokeWidth: 2 } }
}

/** Seçenekleri ayarlardan gelen parametreler (LLM sağlayıcıları, MCP sunucuları, ComfyUI kitaplığı ve sunucuları) */
function paramOptions(pd: ParamDef, settings: SettingsPublic | null, current = ''): { value: string; label: string }[] {
  if (pd.source === 'comfyWorkflow') {
    const lib = settings?.comfyWorkflows ?? []
    const def = lib.find((w) => w.id === settings?.comfyDefaultWorkflow)
    const list = [
      { value: '', label: L(`Varsayılan (${def?.name ?? 'yerleşik SDXL'})`, `Default (${def?.name ?? 'built-in SDXL'})`, `默认（${def?.name ?? '内置 SDXL'}）`) },
      ...lib.map((w) => ({ value: w.id, label: w.produces.length ? `${w.name} · ${w.produces.map((k) => KIND_LABEL[k]).join(', ')}` : w.name })),
      ...BUILTIN_WORKFLOWS.map((w) => ({ value: w.id, label: `${w.name} · ${KIND_LABEL[w.kind]}` }))
    ]
    // Eski sürümlerde yazılmış dosya yolu ya da silinmiş bir workflow
    if (current && !lib.some((w) => w.id === current) && !current.startsWith('builtin:'))
      list.push({
        value: current,
        label: /[\\/]/.test(current) ? L(`Dosya: ${current}`, `File: ${current}`, `文件：${current}`) : L('(silinmiş workflow)', '(deleted workflow)', '（已删除的工作流）')
      })
    return list
  }
  if (pd.source === 'openaiProvider') {
    // Kimlik alanı her sağlayıcının anahtarını kullanabilir; görsel/ses düğümleri yalnızca OpenAI uyumluları
    const all = (settings?.llmProviders ?? []).filter((l) => !l.builtin && (pd.id === 'auth' || l.kind === 'openai'))
    return [
      {
        value: '',
        label:
          pd.id === 'auth'
            ? L('Kimlik yok', 'No credentials', '无凭据')
            : all.length
              ? L(`İlk OpenAI uyumlu (${all[0].name})`, `First OpenAI-compatible (${all[0].name})`, `第一个 OpenAI 兼容（${all[0].name}）`)
              : L('Yok — Ayarlar → Yapay zeka modelleri’nden ekleyin', 'None — add one in Settings → AI models', '无——请在“设置 → AI 模型”中添加')
      },
      ...all.map((l) => ({
        value: l.id,
        label: `${l.name}${l.baseUrl ? ` · ${l.baseUrl.replace(/^https?:\/\//, '').slice(0, 40)}` : ''}${l.hasKey ? '' : L(' (anahtarsız)', ' (no key)', ' （无密钥）')}`
      })),
      ...(current && !all.some((l) => l.id === current) ? [{ value: current, label: L('(silinmiş sağlayıcı)', '(deleted provider)', '（已删除的服务商）') }] : [])
    ]
  }
  if (pd.source === 'backend') {
    const list = settings?.customBackends ?? []
    return [
      { value: '', label: L('Yok (adresi aşağıya yazın)', 'None (type the address below)', '无（在下方输入地址）') },
      ...list.map((b) => ({ value: b.id, label: `${b.name} · ${b.recipe.api === 'gradio' ? 'Gradio' : 'HTTP'}` })),
      ...(current && !list.some((b) => b.id === current) ? [{ value: current, label: L('(kaldırılmış arka uç)', '(removed backend)', '（后端已移除）') }] : [])
    ]
  }
  if (pd.source === 'comfyServer') {
    const servers = settings?.comfyServers ?? []
    const def = servers.find((x) => x.id === settings?.comfyDefaultServer)
    return [
      {
        value: '',
        label: L(`Workflow’un / Ayarlar’ın seçimi (${def?.name ?? 'Otomatik'})`, `Workflow / Settings choice (${def?.name ?? 'Automatic'})`, `工作流 / 设置中的选择（${def?.name ?? '自动'}）`)
      },
      { value: 'auto', label: L('Otomatik', 'Automatic', '自动') },
      ...servers.map((x) => ({ value: x.id, label: x.enabled ? x.name : L(`${x.name} (kapalı)`, `${x.name} (off)`, `${x.name}（已停用）`) })),
      ...(current && current !== 'auto' && !servers.some((x) => x.id === current)
        ? [{ value: current, label: L('(silinmiş sunucu → Otomatik)', '(deleted server → Automatic)', '（服务器已删除 → 自动）') }]
        : [])
    ]
  }
  if (pd.source === 'llm')
    return [
      { value: '', label: L('Yapımcı asistanının modeli', 'Producer assistant’s model', '制作人助手的模型') },
      { value: 'claude', label: 'Claude (Anthropic)' },
      ...(settings?.llmProviders ?? []).map((l) => ({ value: l.id, label: `${l.name} · ${l.model}` }))
    ]
  if (pd.source === 'mcp')
    return [
      { value: '', label: L('Tüm etkin sunucular', 'All enabled servers', '所有已启用的服务器') },
      { value: 'none', label: L('Hiçbiri', 'None', '无') },
      ...(settings?.mcpServers ?? []).map((m) => ({ value: m.id, label: m.enabled ? m.name : L(`${m.name} (kapalı)`, `${m.name} (off)`, `${m.name}（已停用）`) }))
    ]
  return pd.options ?? []
}

function newPipelineId() {
  return 'pl_' + Date.now().toString(36)
}

function Editor({ goJobs }: { goJobs: () => void }) {
  const { project, update, jobs, selectedAssets, saveNow, toast, settings } = useStore()
  const p = project!
  const [pipelineId, setPipelineId] = useState(p.pipelines[0]?.id ?? '')
  const pipeline = p.pipelines.find((pl) => pl.id === pipelineId)
  const [nodes, setNodes] = useState<ForgeRFNode[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const [selId, setSelId] = useState<string | null>(null)
  const [jobId, setJobId] = useState<string>('')
  const [showRun, setShowRun] = useState(false)
  const loadedFor = useRef('')
  const rf = useReactFlow()
  // Web sürümü üretmez: iş hesabın masaüstüne gönderilir, dosyalar o bilgisayara kaydedilir
  const cloud = !!window.forge.isCloud
  const account = useAccount()
  const guest = cloud && account?.state.status === 'guest'
  const signUp = guest ? () => account?.openSignIn('signUp') : undefined
  const remote = useRemote(cloud && !guest)

  // Pipeline değişince tuvali yeniden kur
  useEffect(() => {
    if (!pipeline || loadedFor.current === pipeline.id) return
    loadedFor.current = pipeline.id
    setNodes(pipeline.nodes.map(toRF))
    setEdges(pipeline.edges.map((e) => toRFEdge(e, pipeline.nodes)))
    setSelId(null)
    setJobId('')
    setTimeout(async () => {
      await rf.fitView(OPEN_FIT)
      // Okunur yakınlıkta sığmıyorsa ortalamak iki ucu da keser: hattın başı (girdiler) görünsün
      const ns = rf.getNodes()
      if (!ns.length) return
      const b = rf.getNodesBounds(ns)
      const v = rf.getViewport()
      if (b.x * v.zoom + v.x < 0) await rf.setViewport({ x: 32 - b.x * v.zoom, y: v.y, zoom: v.zoom })
    }, 50)
  }, [pipeline, rf])

  // Tuvaldeki değişiklikleri projeye yaz (sürükleme bitince)
  const commit = useCallback(
    (ns: ForgeRFNode[], es: Edge[]) => {
      if (!pipelineId) return
      update((pr) => ({
        ...pr,
        pipelines: pr.pipelines.map((pl) =>
          pl.id !== pipelineId
            ? pl
            : {
                ...pl,
                nodes: ns.map((n) => ({ id: n.id, type: n.data.defType, position: { x: Math.round(n.position.x), y: Math.round(n.position.y) }, params: n.data.params })),
                edges: es.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle ?? '', target: e.target, targetHandle: e.targetHandle ?? '' }))
              }
        )
      }))
    },
    [pipelineId, update]
  )

  // Kalıcı değişiklik olduğunda işaretlenir; efekt render sonrası projeye yazar
  const dirty = useRef(false)
  useEffect(() => {
    if (!dirty.current) return
    dirty.current = false
    commit(nodes, edges)
  }, [nodes, edges, commit])

  const onNodesChange = useCallback((changes: NodeChange<ForgeRFNode>[]) => {
    setNodes((ns) => applyNodeChanges(changes, ns))
    const removed = new Set(changes.filter((c) => c.type === 'remove').map((c) => c.id))
    if (removed.size) setEdges((es) => es.filter((e) => !removed.has(e.source) && !removed.has(e.target)))
    if (removed.size || changes.some((c) => c.type === 'position' && !c.dragging)) dirty.current = true
    for (const c of changes) if (c.type === 'select' && c.selected) setSelId(c.id)
  }, [])

  const onEdgesChange = useCallback((changes: EdgeChange[]) => {
    setEdges((es) => applyEdgeChanges(changes, es))
    if (changes.some((c) => c.type === 'remove')) dirty.current = true
  }, [])

  const isValidConnection = useCallback(
    (c: Connection | Edge) => {
      if (c.source === c.target) return false
      const s = nodes.find((n) => n.id === c.source)
      const t = nodes.find((n) => n.id === c.target)
      const st = portType(s?.data.defType, c.sourceHandle, 'out')
      const tt = portType(t?.data.defType, c.targetHandle, 'in')
      return !!st && !!tt && portsCompatible(st, tt)
    },
    [nodes]
  )

  const onConnect = useCallback(
    (c: Connection) => {
      const src = nodes.find((n) => n.id === c.source)
      const t = portType(src?.data.defType, c.sourceHandle, 'out')
      setEdges((es) => {
        // Her giriş portuna tek bağlantı
        const filtered = es.filter((e) => !(e.target === c.target && e.targetHandle === c.targetHandle))
        return addEdge({ ...c, id: `${c.source}.${c.sourceHandle}->${c.target}.${c.targetHandle}`, style: { stroke: t ? PORT_COLORS[t] : '#888', strokeWidth: 2 } }, filtered)
      })
      dirty.current = true
    },
    [nodes]
  )

  /** at: ekran konumu (sağ tıkla eklenince tıklanan yer); verilmezse tuvalin ortası */
  const addNode = (type: string, at?: { x: number; y: number }) => {
    const pos = rf.screenToFlowPosition(at ?? { x: window.innerWidth * 0.45, y: window.innerHeight * 0.4 })
    const id = `${type.split('.').pop()}_${Math.random().toString(36).slice(2, 6)}`
    const node: ForgeRFNode = { id, type: 'forge', position: pos, data: { defType: type, params: defaultParams(type) } }
    setNodes((ns) => [...ns, node])
    dirty.current = true
    setSelId(id)
  }

  const setParam = (key: string, value: string | number | boolean) => {
    setNodes((ns) => ns.map((n) => (n.id === selId ? { ...n, data: { ...n.data, params: { ...n.data.params, [key]: value } } } : n)))
    dirty.current = true
  }

  const [newOpen, setNewOpen] = useState(false)
  const createFrom = (tplId: string) => {
    const tpl = tplId === 'empty' ? null : (PIPELINE_TEMPLATES.find((t) => t.id === tplId) ?? p.pipelines.find((t) => t.id === tplId))
    const pl: Pipeline = tpl
      ? { ...structuredClone(tpl), id: newPipelineId(), name: tpl.name + L(' (kopya)', ' (copy)', '（副本）') }
      : { id: newPipelineId(), name: L('Yeni hat', 'New pipeline', '新建管线'), description: '', nodes: [{ id: 'asset', type: 'asset.input', position: { x: 40, y: 150 }, params: {} }], edges: [] }
    update((pr) => ({ ...pr, pipelines: [...pr.pipelines, pl] }))
    setPipelineId(pl.id)
  }

  const removePipeline = () => {
    if (!pipeline || p.pipelines.length <= 1) return
    update((pr) => ({ ...pr, pipelines: pr.pipelines.filter((pl) => pl.id !== pipeline.id) }))
    setPipelineId(p.pipelines.find((pl) => pl.id !== pipeline.id)!.id)
  }

  // Sağ tık menüleri: düğüm (ayarlar / kopya / bağlantıları kes / sil), boş tuval (buraya düğüm ekle, sığdır, hat),
  // bağlantı (sil)
  const removeNodes = (ids: string[]) => {
    setNodes((ns) => ns.filter((n) => !ids.includes(n.id)))
    setEdges((es) => es.filter((e) => !ids.includes(e.source) && !ids.includes(e.target)))
    if (selId && ids.includes(selId)) setSelId(null)
    dirty.current = true
  }
  const nodeMenu = (e: React.MouseEvent, n: ForgeRFNode) => {
    const def = NODE_DEF_MAP[n.data.defType]
    const picked = nodes.filter((x) => x.selected).map((x) => x.id)
    const ids = picked.length > 1 && picked.includes(n.id) ? picked : [n.id]
    const linked = edges.filter((x) => ids.includes(x.source) || ids.includes(x.target)).length
    openContextMenu(e, [
      ids.length === 1 && {
        label: L('Ayarlar', 'Settings', '设置'),
        icon: 'sliders',
        hint: def?.label,
        onSelect: () => {
          setNodes((ns) => ns.map((x) => ({ ...x, selected: x.id === n.id })))
          setSelId(n.id)
        }
      },
      ids.length === 1 && {
        label: L('Kopyasını oluştur', 'Duplicate', '复制'),
        icon: 'copy',
        onSelect: () => {
          const id = `${n.data.defType.split('.').pop()}_${Math.random().toString(36).slice(2, 6)}`
          setNodes((ns) => [
            ...ns.map((x) => ({ ...x, selected: false })),
            { id, type: 'forge', position: { x: n.position.x + 40, y: n.position.y + 60 }, selected: true, data: { defType: n.data.defType, params: structuredClone(n.data.params) } }
          ])
          setSelId(id)
          dirty.current = true
        }
      },
      'sep',
      {
        label: L('Bağlantılarını kes', 'Disconnect', '断开连接'),
        icon: 'link',
        disabled: !linked,
        hint: linked ? String(linked) : undefined,
        onSelect: () => {
          setEdges((es) => es.filter((x) => !ids.includes(x.source) && !ids.includes(x.target)))
          dirty.current = true
        }
      },
      {
        label: ids.length > 1 ? L(`${ids.length} düğümü sil`, `Delete ${ids.length} nodes`, `删除 ${ids.length} 个节点`) : L('Sil', 'Delete', '删除'),
        icon: 'trash',
        danger: true,
        hint: L('Sil tuşu', 'Del', 'Del'),
        onSelect: () => removeNodes(ids)
      }
    ])
  }
  const paneMenu = (e: React.MouseEvent | MouseEvent) => {
    const at = { x: e.clientX, y: e.clientY }
    const entries: MenuEntry[] = [
      {
        label: L('Buraya düğüm ekle', 'Add a node here', '在此添加节点'),
        icon: 'plus',
        items: grouped.map(([cat, defs]) => ({
          label: CATEGORY_META[cat].label,
          hint: String(defs.length),
          items: defs.map((d) => ({ label: d.label, onSelect: () => addNode(d.type, at) }))
        }))
      },
      { label: L('Tümünü sığdır', 'Fit everything', '适应全部'), icon: 'expand', onSelect: () => rf.fitView({ padding: 0.2, duration: 250 }) },
      'sep',
      pipeline && { label: L('Bu hattın kopyasını oluştur', 'Duplicate this pipeline', '复制此管线'), icon: 'copy', onSelect: () => createFrom(pipeline.id) },
      pipeline &&
        p.pipelines.length > 1 && {
          label: L('Bu hattı sil', 'Delete this pipeline', '删除此管线'),
          icon: 'trash',
          danger: true,
          onSelect: async () =>
            (await confirmDialog({
              title: L(`“${pipeline.name}” silinsin mi?`, `Delete “${pipeline.name}”?`, `删除“${pipeline.name}”？`),
              message: L('Bu hatla yapılmış işler Üretim’de kalır.', 'Jobs made with this pipeline stay in Production.', '使用此管线生成的任务仍会保留在“生成队列”中。'),
              danger: true
            })) && removePipeline()
        }
    ]
    openContextMenu(e as React.MouseEvent, entries)
  }
  const edgeMenu = (e: React.MouseEvent, edge: Edge) =>
    openContextMenu(e, [
      {
        label: L('Bağlantıyı sil', 'Delete the connection', '删除连接'),
        icon: 'trash',
        danger: true,
        onSelect: () => {
          setEdges((es) => es.filter((x) => x.id !== edge.id))
          dirty.current = true
        }
      }
    ])

  const pipelineJobs = jobs.filter((j) => j.pipelineId === pipelineId)
  const shownJob = pipelineJobs.find((j) => j.id === jobId) ?? pipelineJobs[0]
  const runState = useMemo(() => shownJob?.nodes ?? {}, [shownJob])
  const sel = nodes.find((n) => n.id === selId)
  const selDef = sel ? NODE_DEF_MAP[sel.data.defType] : undefined

  const grouped = useMemo(() => {
    const m = new Map<NodeCategory, typeof NODE_DEFS>()
    for (const d of NODE_DEFS) m.set(d.category, [...(m.get(d.category) ?? []), d])
    return [...m.entries()]
  }, [])

  if (!pipeline) return <div className="empty">{L('Pipeline yok', 'No pipeline', '无管线')}</div>

  return (
    <div className="pipeline">
      <div className="pl-toolbar">
        <Select value={pipelineId} onChange={setPipelineId} options={p.pipelines.map((pl) => ({ value: pl.id, label: pl.name }))} />
        <input
          className="input"
          style={{ width: 240 }}
          value={pipeline.name}
          onChange={(e) => update((pr) => ({ ...pr, pipelines: pr.pipelines.map((pl) => (pl.id === pipelineId ? { ...pl, name: e.target.value } : pl)) }))}
        />
        <button className="btn" onClick={() => setNewOpen(true)}>
          <Icon name="plus" size={14} /> {L('Yeni hat', 'New pipeline', '新建管线')}
        </button>
        <button
          className="btn ghost danger"
          disabled={p.pipelines.length <= 1}
          title={p.pipelines.length <= 1 ? L('Son hat silinemez', 'The last pipeline cannot be deleted', '最后一个管线无法删除') : undefined}
          onClick={async () =>
            (await confirmDialog({
              title: L(`“${pipeline.name}” silinsin mi?`, `Delete “${pipeline.name}”?`, `删除“${pipeline.name}”？`),
              message: L('Bu hatla yapılmış işler Üretim’de kalır.', 'Jobs made with this pipeline stay in Production.', '使用此管线生成的任务仍会保留在“生成队列”中。'),
              danger: true
            })) && removePipeline()
          }
        >
          <Icon name="trash" size={14} />
        </button>
        <Modal
          open={newOpen}
          onClose={() => setNewOpen(false)}
          size="lg"
          icon={<Icon name="flow" size={18} />}
          title={L('Yeni hat', 'New pipeline', '新建管线')}
          sub={L('Bir şablondan başlayın; sonra düğümleri istediğiniz gibi değiştirin.', 'Start from a template, then change the nodes as you like.', '从模板开始，然后按需修改节点。')}
        >
          <div className="pick-grid">
            {[
              { id: 'empty', name: L('Boş hat', 'Empty pipeline', '空管线'), description: L('Yalnız asset girdisiyle başlar.', 'Starts with just the asset input.', '从资产输入开始。') },
              ...PIPELINE_TEMPLATES,
              { id: pipelineId, name: L('Bu hattı kopyala', 'Copy this pipeline', '复制此管线'), description: pipeline.name }
            ].map((t) => (
              <button
                key={t.id}
                className="pick"
                onClick={() => {
                  createFrom(t.id)
                  setNewOpen(false)
                }}
              >
                <b>{t.name}</b>
                <span>{t.description}</span>
              </button>
            ))}
          </div>
        </Modal>
        <div className="spacer" />
        {pipelineJobs.length > 0 && (
          <Select value={shownJob?.id ?? ''} onChange={setJobId} options={pipelineJobs.slice(0, 30).map((j) => ({ value: j.id, label: `${j.assetName} — ${jobStatusLabel(j.status)}` }))} />
        )}
        <button
          className="btn primary"
          onClick={() => setShowRun(true)}
          title={cloud ? L('İşi bu hesapla açık masaüstüne gönderir', 'Sends the job to the desktop signed in with this account', '把任务发送到使用此账号登录的桌面应用') : undefined}
        >
          {cloud ? <Icon name="monitor" size={15} /> : '▶'} {cloud ? L('Masaüstünde üret', 'Produce on desktop', '在桌面端生成') : L('Çalıştır', 'Run', '运行')}
        </button>
      </div>
      <NeedsBar pipelines={[pipeline.id]} title={L('Bu hat için kurulum eksik', 'Setup is missing for this pipeline', '此管线缺少设置')} />
      <p className="pl-desc muted">{pipeline.description}</p>

      <div className="pl-body">
        <NodePalette grouped={grouped} onAdd={addNode} />

        <div className="canvas">
          <RunStateCtx.Provider value={runState}>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              isValidConnection={isValidConnection}
              onPaneClick={() => setSelId(null)}
              onNodeContextMenu={nodeMenu}
              onPaneContextMenu={paneMenu}
              onEdgeContextMenu={edgeMenu}
              deleteKeyCode={['Delete']}
              colorMode="dark"
              fitView
              fitViewOptions={OPEN_FIT}
              proOptions={{ hideAttribution: true }}
              ariaLabelConfig={{
                'controls.ariaLabel': L('Kontrol paneli', 'Control panel', '控制面板'),
                'controls.zoomIn.ariaLabel': L('Yakınlaştır', 'Zoom in', '放大'),
                'controls.zoomOut.ariaLabel': L('Uzaklaştır', 'Zoom out', '缩小'),
                'controls.fitView.ariaLabel': L('Görünüme sığdır', 'Fit view', '适应视图'),
                'controls.interactive.ariaLabel': L('Etkileşimi aç veya kapat', 'Toggle interactivity', '切换交互状态'),
                'minimap.ariaLabel': L('Mini harita', 'Mini map', '小地图'),
                'handle.ariaLabel': L('Bağlantı noktası', 'Connection handle', '连接端口'),
                'node.a11yDescription.default': L(
                  'Düğümü Enter veya boşluk ile seçin, Delete ile silin, Esc ile iptal edin.',
                  'Use Enter or Space to select a node, Delete to remove it and Esc to cancel.',
                  '按 Enter 或空格选择节点，按 Delete 删除，按 Esc 取消。'
                ),
                'node.a11yDescription.keyboardDisabled': L(
                  'Düğümü Enter veya boşluk ile seçin. Ok tuşlarıyla taşıyın, Delete ile silin, Esc ile iptal edin.',
                  'Use Enter or Space to select a node. Move it with the arrow keys, remove it with Delete and cancel with Esc.',
                  '按 Enter 或空格选择节点。用方向键移动，按 Delete 删除，按 Esc 取消。'
                ),
                'node.a11yDescription.ariaLiveMessage': ({ x, y }) => L(`Düğüm taşındı. Yeni konum: x ${x}, y ${y}`, `Node moved. New position: x ${x}, y ${y}`, `已移动节点。新位置：x ${x}，y ${y}`),
                'edge.a11yDescription.default': L(
                  'Bağlantıyı Enter veya boşluk ile seçin, Delete ile silin, Esc ile iptal edin.',
                  'Use Enter or Space to select an edge, Delete to remove it and Esc to cancel.',
                  '按 Enter 或空格选择连线，按 Delete 删除，按 Esc 取消。'
                )
              }}
            >
              <Background gap={20} size={1} />
              <Controls />
              <MiniMap pannable zoomable nodeColor={(n) => CATEGORY_META[NODE_DEF_MAP[(n as ForgeRFNode).data.defType]?.category ?? 'input'].color} />
            </ReactFlow>
          </RunStateCtx.Provider>
        </div>

        <div className="inspector">
          {sel && selDef ? (
            <>
              <h3>{selDef.label}</h3>
              <p className="muted small">{selDef.description}</p>
              <div className="muted small mono">id: {sel.id}</div>
              {selDef.params.map((pd) => {
                const v = sel.data.params[pd.id] ?? pd.default
                return (
                  <Field key={pd.id} label={pd.label} help={pd.help}>
                    {pd.type === 'select' ? (
                      <Select value={String(v)} onChange={(x) => setParam(pd.id, x)} options={paramOptions(pd, settings, String(v))} />
                    ) : pd.type === 'bool' ? (
                      <Toggle value={v === true} onChange={(x) => setParam(pd.id, x)} />
                    ) : pd.type === 'number' ? (
                      <NumberInput value={Number(v)} step={pd.id === 'prompt_influence' ? 0.05 : 1} onChange={(x) => setParam(pd.id, x)} />
                    ) : pd.type === 'textarea' ? (
                      <TextArea value={String(v)} onChange={(x) => setParam(pd.id, x)} />
                    ) : (
                      <TextInput value={String(v)} onChange={(x) => setParam(pd.id, x)} />
                    )}
                  </Field>
                )
              })}
              {sel.data.defType === 'agent.task' && pipeline && <AgentTrust pipelineId={pipeline.id} nodeId={sel.id} params={sel.data.params} />}
              {shownJob?.nodes[sel.id]?.logs.length ? (
                <div className="logs small">
                  {shownJob.nodes[sel.id].logs.slice(-40).map((l, i) => (
                    <div key={i}>{l}</div>
                  ))}
                </div>
              ) : null}
            </>
          ) : (
            <div className="muted small">
              {cloud && (
                <div className="pl-remote">
                  <h4>{L('Masaüstüne gönderilen işler', 'Jobs sent to a desktop', '已发送到桌面的任务')}</h4>
                  <RemoteDeviceLine devices={remote.devices} onSignUp={signUp} error={remote.error} />
                  {!guest && <RemoteJobList jobs={remote.jobs} onChanged={() => void remote.refresh()} limit={6} />}
                </div>
              )}
              <p>{L('Bir node seçin ya da soldaki listeden ekleyin.', 'Select a node or add one from the list on the left.', '选择一个节点，或从左侧列表添加。')}</p>
              <p>
                {L(
                  'Portları sürükleyerek bağlayın. Renkler veri tipini gösterir; uyumsuz portlar bağlanmaz. Silmek için ',
                  'Drag between ports to connect them. Colors show the data type; incompatible ports do not connect. To delete, press ',
                  '在端口之间拖动即可连接。颜色表示数据类型，不兼容的端口无法连接。要删除，请按 '
                )}
                <b>{L('Delete', 'Delete', 'Delete')}</b>.
              </p>
              <p>
                {L(
                  'Kalite Kontrol node’u başarısız olursa kendisine en yakın Prompt Motoru’na geri bildirim gönderir ve aradaki adımlar yeniden çalışır.',
                  'If a Quality Check node fails, it sends feedback to the nearest Prompt Engine and the steps in between run again.',
                  '如果质量检查节点失败，它会向最近的提示词引擎发送反馈，并重新运行中间步骤。'
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      {showRun && (
        <RunDialog
          onClose={() => setShowRun(false)}
          preselected={selectedAssets}
          remote={cloud ? remote.devices : undefined}
          remoteError={remote.error}
          onSignUp={signUp}
          onRun={async (ids) => {
            await saveNow()
            if (cloud) {
              let job
              try {
                job = await window.forge.remote.send({ pipelineId, assetIds: ids })
              } catch (e) {
                toast((e as Error).message, 'error')
                return
              }
              const d = job.deviceName ?? remote.devices?.find((x) => x.accepts && x.online)?.name
              toast(
                d
                  ? L(`${ids.length} asset masaüstüne gönderildi (${d})`, `${ids.length} asset(s) sent to the desktop (${d})`, `${ids.length} 个资产已发送到桌面（${d}）`)
                  : L(
                      `${ids.length} asset sıraya kondu; masaüstü açılınca üretilir`,
                      `${ids.length} asset(s) queued; produced when a desktop opens`,
                      `${ids.length} 个资产已排队，桌面应用上线后会自动生成`
                    ),
                'ok'
              )
              setShowRun(false)
              void remote.refresh()
              return
            }
            if (!(await ensureNeeds({ pipelineIds: [pipelineId] }))) return
            const started = await window.forge.run.start(pipelineId, ids)
            toast(L(`${started.length} iş başladı`, `${started.length} jobs started`, `${started.length} 个任务已开始`), 'ok')
            setJobId(started[0]?.id ?? '')
            setShowRun(false)
            if (started.length > 1) goJobs()
          }}
        />
      )}
    </div>
  )
}

function RunDialog({
  onClose,
  onRun,
  preselected,
  remote,
  remoteError,
  onSignUp
}: {
  onClose: () => void
  onRun: (ids: string[]) => Promise<void>
  preselected: string[]
  remoteError?: string
  /** Web, hesapsız: gönderim yerine hesap açma */
  onSignUp?: () => void
  /** Web sürümü: işi alacak masaüstleri (tanımlıysa iş masaüstüne gönderilir) */
  remote?: RemoteDevice[] | null
}) {
  const { project } = useStore()
  const [q, setQ] = useState('')
  const [ids, setIds] = useState<string[]>(preselected)
  const matches = project!.assets.filter((a) => !q || `${a.id} ${a.name}`.toLocaleLowerCase('tr').includes(q.toLocaleLowerCase('tr')))
  const assets = matches.slice(0, 200)
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{L('Hangi asset(ler) üretilsin?', 'Which asset(s) should be generated?', '要生成哪些资产？')}</h2>
        {remote !== undefined && <RemoteDeviceLine devices={remote} onSignUp={onSignUp} error={remoteError} />}
        <input className="input" autoFocus placeholder={L('Ara…', 'Search…', '搜索…')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="modal-list">
          {assets.map((a) => (
            <label key={a.id} className="modal-row">
              <input type="checkbox" checked={ids.includes(a.id)} onChange={() => setIds(ids.includes(a.id) ? ids.filter((x) => x !== a.id) : [...ids, a.id])} />
              <span className="mono">{a.id}</span> {a.name}
            </label>
          ))}
          {!assets.length && (
            <p className="muted" style={{ padding: '8px 10px' }}>
              {project!.assets.length
                ? L(`“${q}” ile eşleşen asset yok.`, `No asset matches “${q}”.`, `没有与“${q}”匹配的资产。`)
                : L("Asset yok — önce Asset Listesi'nden içe aktarın.", 'No assets — import some in the Asset List first.', '暂无资产——请先在资产列表中导入。')}
            </p>
          )}
          {matches.length > assets.length && (
            <p className="muted small" style={{ padding: '8px 10px' }}>
              {L(
                `İlk ${assets.length} gösteriliyor (${matches.length} eşleşme) — aramayla daraltın.`,
                `Showing the first ${assets.length} of ${matches.length} — narrow it down with the search.`,
                `仅显示前 ${assets.length} 个（共 ${matches.length} 个匹配）——请用搜索缩小范围。`
              )}
            </p>
          )}
        </div>
        <div className="row between">
          <span className="muted">
            {L(`${ids.length} seçili`, `${ids.length} selected`, `已选 ${ids.length} 项`)}
            {remote !== undefined &&
              ids.length > REMOTE_MAX_ASSETS &&
              L(` · bir seferde en çok ${REMOTE_MAX_ASSETS}`, ` · at most ${REMOTE_MAX_ASSETS} at a time`, ` · 每次最多 ${REMOTE_MAX_ASSETS} 项`)}
          </span>
          <div className="row">
            <button className="btn ghost" onClick={onClose}>
              {L('Vazgeç', 'Cancel', '取消')}
            </button>
            {onSignUp ? (
              <button
                className="btn primary"
                onClick={() => {
                  onClose()
                  onSignUp()
                }}
              >
                {L('Ücretsiz hesap aç', 'Open a free account', '创建免费账号')}
              </button>
            ) : (
              <AsyncButton className="primary" disabled={!ids.length || (remote !== undefined && ids.length > REMOTE_MAX_ASSETS)} onClick={() => onRun(ids)}>
                {remote !== undefined ? L('Masaüstüne gönder', 'Send to desktop', '发送到桌面') : `▶ ${L('Başlat', 'Start', '开始')}`}
              </AsyncButton>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

export default function PipelinePage({ goJobs }: { goJobs: () => void }) {
  return (
    <ReactFlowProvider>
      <Editor goJobs={goJobs} />
    </ReactFlowProvider>
  )
}

/** Node listesi: arama ve açılır kapanır kategoriler (açık / kapalı hali hatırlanır) */
function NodePalette({ grouped, onAdd }: { grouped: [NodeCategory, (typeof NODE_DEFS)[number][]][]; onAdd: (type: string) => void }) {
  const [q, setQ] = useState('')
  const [closed, setClosed] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('forge.palette.closed') ?? '[]') as string[]
    } catch {
      return []
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('forge.palette.closed', JSON.stringify(closed))
    } catch {
      /* depolama kapalı */
    }
  }, [closed])
  const needle = q.trim().toLocaleLowerCase()
  const shown = grouped.map(([cat, defs]) => [cat, needle ? defs.filter((d) => `${d.label} ${d.description}`.toLocaleLowerCase().includes(needle)) : defs] as const).filter(([, defs]) => defs.length)
  return (
    <div className="palette">
      <div className="palette-search">
        <Icon name="search" size={13} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Node ara…', 'Search nodes…', '搜索节点…')} />
        {q && (
          <button className="lm-x" onClick={() => setQ('')} aria-label={L('Temizle', 'Clear', '清除')}>
            <Icon name="x" size={11} />
          </button>
        )}
      </div>
      {shown.map(([cat, defs]) => {
        const open = !!needle || !closed.includes(cat)
        return (
          <div key={cat} className={`palette-group ${open ? 'open' : ''}`} style={{ ['--c' as string]: CATEGORY_META[cat].color }}>
            <button className="palette-title" onClick={() => setClosed((c) => (c.includes(cat) ? c.filter((x) => x !== cat) : [...c, cat]))} aria-expanded={open}>
              <i />
              <span>{CATEGORY_META[cat].label}</span>
              <em>{defs.length}</em>
              <Icon name="chevron" size={11} className="palette-caret" />
            </button>
            {open &&
              defs.map((d) => (
                <button key={d.type} className="palette-item" title={d.description} onClick={() => onAdd(d.type)}>
                  {d.label}
                </button>
              ))}
          </div>
        )
      })}
      {!shown.length && <p className="palette-none">{L('Eşleşen node yok', 'No matching node', '没有匹配的节点')}</p>}
    </div>
  )
}
