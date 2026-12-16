// SPDX-License-Identifier: AGPL-3.0-only
// Ayarlar → Yerel araçlar → ComfyUI workflow kitaplığı: dosyadan / sürükle-bırak / yapıştırarak ekle, adlandır,
// tercih edilen sunucuyu seç, sunucularda eksik düğüm ve model denetle. Düğümler workflow'u bu listeden seçer.
import { useState, type DragEvent } from 'react'
import type { ComfyFit, ComfyWorkflowEntry } from '../../../shared/types'
import { KIND_LABEL } from '../../../shared/comfyServers'
import { useStore } from '../store'
import { Icon } from './icons'

import { L } from '../../../shared/i18n'
function FitList({ fits }: { fits: ComfyFit[] }) {
  return (
    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {fits.map((f) => (
        <div key={f.serverId} className="small row" style={{ alignItems: 'flex-start' }}>
          <span className={`chip ${f.ok ? 'ok' : f.online ? 'pink' : ''}`} style={{ flex: 'none' }}>
            {f.ok ? '✓' : f.online ? '✗' : '–'} {f.serverName}
          </span>
          <span className="muted" style={{ flex: 1, minWidth: 0 }}>
            {!f.online
              ? L('kapalı', 'offline', '离线') + (f.error ? ` — ${f.error.slice(0, 120)}` : '')
              : f.ok
                ? L('çalıştırabilir', 'can run', '可以运行') + (f.queue ? L(` · kuyruk ${f.queue}`, ` · queue ${f.queue}`, ` · 队列 ${f.queue}`) : '') + (f.error ? ` · ${f.error}` : '')
                : [
                    f.missingNodes.length ? L(`eksik düğüm: ${f.missingNodes.join(', ')}`, `missing nodes: ${f.missingNodes.join(', ')}`, `缺少节点：${f.missingNodes.join(', ')}`) : '',
                    f.missingModels.length ? L(`eksik model: ${f.missingModels.join(', ')}`, `missing models: ${f.missingModels.join(', ')}`, `缺少模型：${f.missingModels.join(', ')}`) : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')}
          </span>
        </div>
      ))}
      {fits.some((f) => f.online && !f.ok) && (
        <div className="dim small">
          {L(
            'Eksikleri o bilgisayardaki ComfyUI Manager’dan kurun (Install Missing Custom Nodes / Model Manager).',
            'Install the missing items using ComfyUI Manager on that computer (Install Missing Custom Nodes / Model Manager).',
            '请在对应电脑上通过 ComfyUI Manager 安装缺失项（Install Missing Custom Nodes / Model Manager）。'
          )}
        </div>
      )}
    </div>
  )
}

export default function ComfyLibrary() {
  const { settings, setSettings, toast } = useStore()
  const s = settings!
  const [busy, setBusy] = useState('')
  const [paste, setPaste] = useState<{ name: string; json: string } | null>(null)
  const [fits, setFits] = useState<Record<string, ComfyFit[]>>({})
  const [drag, setDrag] = useState(false)

  const reload = async () => setSettings(await window.forge.settings.get())
  const act = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key)
    try {
      await fn()
      if (ok) toast(ok, 'ok')
    } catch (e) {
      toast((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), 'error')
    } finally {
      setBusy('')
      await reload()
    }
  }

  const importFiles = (files: string[]) =>
    act('import', async () => {
      const added: ComfyWorkflowEntry[] = []
      for (const f of files) added.push(await window.forge.comfy.wf.import({ file: f }))
      if (added.length) toast(`Eklendi: ${added.map((w) => w.name).join(', ')}`, 'ok')
    })

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDrag(false)
    const files = [...e.dataTransfer.files].filter((f) => /\.json$/i.test(f.name))
    if (files.length) Promise.all(files.map((f) => window.forge.dropFile(f))).then(importFiles, (err: Error) => toast(err.message, 'error'))
    else toast(L('Yalnızca .json workflow dosyaları eklenebilir', 'Only .json workflow files can be added', '只能添加 .json 工作流文件'), 'error')
  }

  const lib = s.comfyWorkflows
  return (
    <div
      className={`comfy-lib ${drag ? 'drag' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={onDrop}
      style={drag ? { outline: '2px dashed var(--accent)', outlineOffset: 4, borderRadius: 10 } : undefined}
    >
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
        <button className="btn primary" disabled={busy === 'import'} onClick={async () => importFiles(await window.forge.pickFiles([{ name: 'ComfyUI workflow (API)', extensions: ['json'] }], true))}>
          {busy === 'import' ? <span className="spinner" /> : <Icon name="plus" size={13} />} {L('Dosyadan ekle…', 'Add from file…', '从文件添加…')}
        </button>
        <button className="btn" onClick={() => setPaste(paste ? null : { name: '', json: '' })}>
          {L('JSON yapıştır', 'Paste JSON', '粘贴 JSON')}
        </button>
        <span className="dim small">{L('ya da .json dosyalarını buraya sürükleyin', 'or drag .json files here', '或将 .json 文件拖到这里')}</span>
        <span className="spacer" />
        <span className="dim small">{L('Varsayılan', 'Default', '默认')}</span>
        <select className="input" style={{ width: 220 }} value={s.comfyDefaultWorkflow} onChange={(e) => act('default', () => window.forge.comfy.wf.setDefault(e.target.value))}>
          <option value="">{L('Yerleşik SDXL şablonu', 'Built-in SDXL template', '内置 SDXL 模板')}</option>
          {lib.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      {paste && (
        <div className="mcp-row">
          <input
            className="input"
            style={{ width: '100%', marginBottom: 6 }}
            placeholder={L('Ad (ör. TRELLIS.2 görselden 3D)', 'Name (e.g. TRELLIS.2 image to 3D)', '名称（例如 TRELLIS.2 图像转 3D）')}
            value={paste.name}
            onChange={(e) => setPaste({ ...paste, name: e.target.value })}
          />
          <textarea
            className="input"
            rows={6}
            style={{ width: '100%', fontFamily: 'Cascadia Mono, Consolas, monospace', fontSize: 12 }}
            placeholder={L(
              'ComfyUI → Workflow → Export (API) çıktısı: {"3": {"class_type": "KSampler", …}}',
              'ComfyUI → Workflow → Export (API) output: {"3": {"class_type": "KSampler", …}}',
              'ComfyUI → Workflow → Export (API) 的输出：{"3": {"class_type": "KSampler", …}}'
            )}
            value={paste.json}
            onChange={(e) => setPaste({ ...paste, json: e.target.value })}
          />
          <div className="row" style={{ marginTop: 6 }}>
            <span className="spacer" />
            <button className="btn ghost" onClick={() => setPaste(null)}>
              {L('Vazgeç', 'Cancel', '取消')}
            </button>
            <button
              className="btn primary"
              disabled={!paste.json.trim() || busy === 'paste'}
              onClick={() =>
                act('paste', async () => {
                  const w = await window.forge.comfy.wf.import({ json: paste.json, name: paste.name })
                  setPaste(null)
                  toast(L(`Eklendi: ${w.name}`, `Added: ${w.name}`, `已添加：${w.name}`), 'ok')
                })
              }
            >
              {L('Ekle', 'Add', '添加')}
            </button>
          </div>
        </div>
      )}

      {!lib.length && !paste && (
        <div className="set-note">
          <Icon name="flow" size={15} />
          <span>
            {L('Henüz workflow yok. ComfyUI’da workflow’unuzu kurun, ', 'No workflows yet. Build your workflow in ComfyUI, save it with ', '还没有工作流。在 ComfyUI 中搭建工作流，然后用 ')}
            <b>Workflow → Export (API)</b>
            {L(
              ' ile kaydedip buraya ekleyin. AssetForge’un dolduracağı düğümlerin başlığını ',
              ' and add it here. You can title the nodes AssetForge should fill as ',
              ' 保存后在此处添加。你可以将造物工坊需要填充的节点标题设为 '
            )}
            <code>AF:prompt</code>, <code>AF:image</code>, <code>AF:seed</code> …{L(' yapabilirsiniz; yoksa tahmin eder.', '; otherwise it guesses.', '；否则它会自行猜测。')}
          </span>
        </div>
      )}

      {lib.map((w) => (
        <div key={w.id} className="mcp-row">
          <div className="row" style={{ marginBottom: 6 }}>
            <input
              key={`${w.id}:${w.name}`}
              className="input"
              style={{ flex: 1 }}
              defaultValue={w.name}
              title={L('Ad', 'Name', '名称')}
              onBlur={(e) => {
                const v = e.target.value.trim()
                if (v && v !== w.name) void act(`name:${w.id}`, () => window.forge.comfy.wf.update(w.id, { name: v }))
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
            <select
              className="input"
              style={{ width: 230 }}
              title={L(
                'Bu workflow’u tercihen hangi sunucu çalıştırsın? Düğümde ayrıca seçilebilir.',
                'Which server should preferably run this workflow? Nodes can override it.',
                '优先由哪个服务器运行此工作流？节点可以单独覆盖。'
              )}
              value={w.serverId}
              onChange={(e) => act(`srv:${w.id}`, () => window.forge.comfy.wf.update(w.id, { serverId: e.target.value }))}
            >
              <option value="">{L('Sunucu: düğümün / Ayarlar’ın seçimi', 'Server: node / Settings choice', '服务器：按节点或设置中的选择')}</option>
              <option value="auto">{L('Sunucu: Otomatik', 'Server: Automatic', '服务器：自动')}</option>
              {s.comfyServers.map((x) => (
                <option key={x.id} value={x.id}>
                  {L('Sunucu:', 'Server:', '服务器：')} {x.name}
                </option>
              ))}
            </select>
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {w.produces.length ? (
              w.produces.map((k) => (
                <span key={k} className="chip accent">
                  {KIND_LABEL[k]}
                </span>
              ))
            ) : (
              <span
                className="chip"
                title={L(
                  'Kaydetme düğümü tanınmadı; çıktılar dosya uzantısından anlaşılır',
                  'No save node recognized; outputs are told apart by file extension',
                  '未识别到保存节点；输出类型通过文件扩展名区分'
                )}
              >
                {L('çıktı: ?', 'output: ?', '输出：？')}
              </span>
            )}
            <span className="chip cyan" title={L('AssetForge’un doldurabildiği girişler', 'Inputs AssetForge can fill', '造物工坊可填充的输入')}>
              {L('girişler', 'inputs', '输入')}: {w.roles.length ? w.roles.join(', ') : L('yok', 'none', '无')}
            </span>
            <span className="chip" title={w.classTypes.join('\n')}>
              {L(`${w.classTypes.length} düğüm türü`, `${w.classTypes.length} node types`, `${w.classTypes.length} 种节点类型`)}
            </span>
            {w.models.length > 0 && (
              <span className="chip" title={w.models.join('\n')}>
                {w.models.length} {L('model', 'model', '个模型')}
              </span>
            )}
            <span className="spacer" />
            <button
              className="btn"
              disabled={busy === `fit:${w.id}`}
              title={L(
                'Her sunucuda bu workflow’un düğümleri ve modelleri kurulu mu?',
                'Are this workflow’s nodes and models installed on each server?',
                '每个服务器上都安装了这个工作流的节点和模型吗？'
              )}
              onClick={async () => {
                setBusy(`fit:${w.id}`)
                try {
                  const r = await window.forge.comfy.wf.fit(w.id)
                  setFits((f) => ({ ...f, [w.id]: r }))
                } catch (e) {
                  toast((e as Error).message, 'error')
                } finally {
                  setBusy('')
                }
              }}
            >
              {busy === `fit:${w.id}` ? <span className="spinner" /> : <Icon name="check" size={13} />} {L('Sunucularda denetle', 'Check servers', '检查服务器')}
            </button>
            <button
              className="btn ghost"
              title={L('ComfyUI’da yeniden dışa aktardığınız dosyayla değiştir', 'Replace with a file you exported again from ComfyUI', '替换为你从 ComfyUI 重新导出的文件')}
              onClick={async () => {
                const [f] = await window.forge.pickFiles([{ name: 'ComfyUI workflow (API)', extensions: ['json'] }])
                if (f) await act(`rep:${w.id}`, () => window.forge.comfy.wf.replace(w.id, { file: f }), L(`${w.name} güncellendi`, `${w.name} updated`, `${w.name} 已更新`))
              }}
            >
              <Icon name="refresh" size={13} />
            </button>
            <button className="btn ghost" title={L('Kopyasını oluştur', 'Duplicate', '创建副本')} onClick={() => act(`dup:${w.id}`, () => window.forge.comfy.wf.duplicate(w.id))}>
              <Icon name="plus" size={13} />
            </button>
            <button className="btn ghost" title={L('Dosyayı klasörde göster', 'Show file in folder', '在文件夹中显示')} onClick={() => window.forge.comfy.wf.show(w.id)}>
              <Icon name="folder" size={13} />
            </button>
            <button
              className="btn ghost"
              title={L('Kitaplıktan sil', 'Remove from library', '从库中移除')}
              onClick={() => act(`del:${w.id}`, () => window.forge.comfy.wf.remove(w.id), L(`${w.name} silindi`, `${w.name} removed`, `已移除 ${w.name}`))}
            >
              <Icon name="trash" size={14} />
            </button>
          </div>
          {fits[w.id] && <FitList fits={fits[w.id]} />}
        </div>
      ))}
    </div>
  )
}
