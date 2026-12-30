import * as T from 'three'
import { animate, type Light, type PoolSet } from './pool'
import type { Run } from '../core/run'

function projection(size: number) {
  return new T.WebGLRenderTarget(size, size, {
    depthTexture: new T.DepthTexture(size, size),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
}
export class SunShadows {
  camera = new T.OrthographicCamera(-31, 31, 32, -32, 0.4, 148)
  fine = projection(1536)
  fast = projection(512)
  offset = new T.Vector3()
  mat = new T.MeshDepthMaterial({ side: T.DoubleSide })
  legs: T.ShaderMaterial
  constructor(public l: Light) {
    this.legs = new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms: { clock: l.clock },
      vertexShader: `
      attribute vec4 joint,cycle,gesture;
      attribute vec2 feature;
      uniform float clock;
      mat2 rot(float x){float c=cos(x),s=sin(x);return mat2(c,-s,s,c);}
      void main(){
        vec3 p=position, normalV=normal;
        ${animate}
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
      fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
    })
  }
  frame(p: PoolSet, render: T.WebGLRenderer, r: Run, low: boolean) {
    const l = this.l
    if (
      r.planes ||
      !render.capabilities.isWebGL2 ||
      (low && (r.group.length > 12 || render.getPixelRatio() < 0.74))
    ) {
      l.castAmount.value = 0
      return
    }
    const { camera: cam } = this,
      rt = low ? this.fast : this.fine
    const width = 20 + Math.min(13, Math.sqrt(r.group.length) * 1.25)
    const offset = this.offset.set(r.x * 0.64, 0, -r.s - 4)
    cam.left = -width
    cam.right = width
    cam.bottom = -width
    cam.top = width
    cam.updateProjectionMatrix()
    cam.position.copy(l.sun.value).multiplyScalar(68).add(offset)
    cam.lookAt(offset)
    cam.updateMatrixWorld()
    for (const [key, pool] of p.all) {
      if (pool.cycles) pool.mesh.layers.enable(3)
      else if (
        key.startsWith('tree') ||
        key.startsWith('rock') ||
        key === 'edge' ||
        key.startsWith('lod-tree') ||
        key.startsWith('lod-rock')
      )
        pool.mesh.layers.enable(2)
    }
    l.shadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const saved = render.getRenderTarget(),
      clear = render.autoClear
    render.setRenderTarget(rt)
    render.autoClear = false
    render.clear()
    cam.layers.set(2)
    p.scene.overrideMaterial = this.mat
    render.render(p.scene, cam)
    cam.layers.set(3)
    p.scene.overrideMaterial = this.legs
    render.render(p.scene, cam)
    render.setRenderTarget(saved)
    render.autoClear = clear
    p.scene.overrideMaterial = null
    l.castAmount.value = (1 - r.night * 0.47) * (low ? 0.81 : 1)
    l.castTexel.value.set(1 / rt.width, 1 / rt.height)
    l.occlusion.value = rt.depthTexture
  }
  dispose() {
    this.fine.dispose()
    this.fast.dispose()
    this.mat.dispose()
    this.legs.dispose()
  }
}
