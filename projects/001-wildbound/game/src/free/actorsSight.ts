import { BufferGeometry, InstancedBufferAttribute, ShaderMaterial, type PerspectiveCamera } from 'three'
import type { PoolSet } from '../view/pool'
import { clamp, ease } from '../core/math'
import { heightOf, sizeOf } from './camera'
import type { Landscape } from './terrain'
import type { Animal } from './model'

const ramp = (n: number) => ease(clamp(n, 0, 1))

// A sightline starts at the camera and ends at the focal animal's
// shoulders. A grazing herd behind the subject should stay fully visible.
export class Sightline {
  private nx = 0
  private nz = 0
  private length = 0
  private rise = 0
  private size = 1
  private fade?: ShaderMaterial
  constructor(private p: PoolSet) {}
  aim(camera: PerspectiveCamera, focus: Animal, land: Landscape) {
    const eye = camera.position
    const x = focus.x - eye.x,
      z = focus.z - eye.z
    const length = (this.length = Math.max(0.01, Math.hypot(x, z)))
    this.nx = x / length
    this.nz = z / length
    this.rise = (land.height(focus.x, focus.z) + 0.827 * heightOf(focus) - eye.y) / length
    this.size = sizeOf(focus)
  }
  cover(a: Animal, dx: number, dz: number, above: number, size: number) {
    const { nx, nz, length, rise } = this
    const forward = dx * nx + dz * nz
    if (forward > length || forward < -size * 1.79) return 0
    const top = heightOf(a) * 1.62 - above - forward * rise
    if (top < -0.98) return 0
    const across = Math.abs(dx * nz - dz * nx)
    const big = a.kind === 'elephant'
    const side = Math.abs(Math.sin(a.yaw) * nz + Math.cos(a.yaw) * nx)
    const width = size * (big ? 1.13 + side * 0.6 : 0.53 + side * 0.674)
    // Leave room at both edges of the lead animal, particularly when
    // an elephant's ears reach in from the side of the frame.
    const pad = (big ? 0.741 : 0.469) * this.size
    const reach = ramp((width + pad + 1.08 - across) / 1.27)
    const front = ramp((length - forward) / Math.max(1.15, size * 0.98))
    return front * reach * ramp((top + 0.98) / 1.43)
  }

  // Move only an occluder's instance into a small, transparent batch. Its
  // static vertex data and animated sun shadow are shared with the opaque
  // pass. The selected subject's material, draw order and tint never change.
  soften(id: string, before: number, hidden: number) {
    const base = this.p.get(id)
    if (base.mesh.count === before) return
    const key = 'sight-' + id
    let veil = this.p.get(key)
    if (!veil) {
      const source = this.p.animalMat as ShaderMaterial
      this.fade ??= new ShaderMaterial({
        uniforms: source.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader:
          'attribute float visibility; varying float veil;\n' +
          source.vertexShader.replace('void main(){', 'void main(){veil=visibility;'),
        fragmentShader:
          'varying float veil;\n' +
          source.fragmentShader.replace('vec4(paint*shade,1.)', 'vec4(paint*shade,veil)'),
      })
      const original = base.mesh.geometry
      const geometry = new BufferGeometry()
      geometry.setIndex(original.index)
      for (const name in original.attributes)
        if (name !== 'cycle' && name !== 'gesture') geometry.setAttribute(name, original.getAttribute(name))
      geometry.setAttribute('visibility', new InstancedBufferAttribute(new Float32Array(base.limit), 1))
      veil = this.p.add(key, geometry, base.limit, this.fade, true)
      veil.mesh.renderOrder = 2
    }
    if (veil.mesh.count === veil.limit) return
    const i = --base.mesh.count,
      j = veil.mesh.count++
    veil.mesh.instanceMatrix.copyAt(j, base.mesh.instanceMatrix, i)
    veil.cycles!.copyAt(j, base.cycles!, i)
    veil.gestures!.copyAt(j, base.gestures!, i)
    const opacity = veil.mesh.geometry.getAttribute('visibility')
    opacity.setX(j, 1 - hidden * 0.976)
    opacity.needsUpdate = true
  }
}
