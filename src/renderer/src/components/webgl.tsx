// SPDX-License-Identifier: AGPL-3.0-only
// WebGL güvenliği: uzak masaüstü, sanal makine, eski sürücü ya da kapalı donanım hızlandırmasında WebGLRenderer
// oluşturulamaz ve hata fırlatır. 3B önizlemeler bunu yakalar ve bozulmak yerine bilgi kutusu gösterir.
import * as THREE from 'three'
import { L } from '../../../shared/i18n'
import { Icon } from './icons'

/** WebGLRenderer oluşturur; bu bilgisayarda WebGL açılamıyorsa null döner (hata günlüğe uyarı olarak düşer) */
export function makeRenderer(opts: THREE.WebGLRendererParameters): THREE.WebGLRenderer | null {
  try {
    return new THREE.WebGLRenderer(opts)
  } catch (e) {
    console.warn('[webgl] 3B önizleme açılamadı:', (e as Error).message)
    return null
  }
}

/** 3B önizleme yerine gösterilen kutu */
export function NoWebGL({ height, compact }: { height?: number | string; compact?: boolean }) {
  return (
    <div className={`no-webgl ${compact ? 'compact' : ''}`} style={height !== undefined ? { height } : undefined} role="status">
      <span className="es-icon">
        <Icon name="cube" size={22} />
      </span>
      <b>{L('3D önizleme bu bilgisayarda açılamıyor', '3D preview cannot open on this computer', '这台电脑无法打开 3D 预览')}</b>
      <p>
        {L(
          'Ekran kartı WebGL’i desteklemiyor ya da kapalı (uzak masaüstü, sanal makine, eski sürücü veya kapalı donanım hızlandırması). Dosyalar yine üretilir ve dışa aktarılır; yalnız önizleme görünmez.',
          'The graphics card does not support WebGL or it is turned off (remote desktop, virtual machine, old driver or hardware acceleration off). Files are still made and exported; only the preview is missing.',
          '显卡不支持或已关闭 WebGL（远程桌面、虚拟机、驱动过旧或硬件加速已关闭）。文件仍会正常生成并导出，只是无法显示预览。'
        )}
      </p>
    </div>
  )
}
