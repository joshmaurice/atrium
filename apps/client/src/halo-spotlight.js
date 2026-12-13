// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-spotlight.js — while an object's halo is open, the view outside the
 * object's own shape is dimmed and the object stays bright
 * (devtasks/PREBRIEF-halos-2.md §13.2, the operator's DEV note: the halo acts
 * on the whole object, not on the point that was clicked).
 *
 * Drawn after each frame, over what the stage has just rendered:
 * 1. the object alone is rendered (the object as the render root, so the
 *    scene's lights and its render state are untouched: the fresh check's
 *    S-2), every mesh through a mask material that writes no colour and tests
 *    no depth, so its WHOLE shape marks the stencil buffer, even where
 *    something stands in front of it (the operator, ~20:24 PT). A mask copies
 *    its source's texture cut-out (map, alphaMap, alphaTest), so leaves and
 *    fences mark their own shape, not rectangles (the fresh check's S-3);
 * 2. one quad over the view dims wherever the stencil is not marked;
 * 3. the overlays (the selection outline) are drawn again, over the dimming.
 *
 * `draw` answers false when it can't (no stencil buffer, nothing drawn in the
 * object, a hidden ancestor): the halo then keeps its soft circle.
 */

/**
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {import('three').WebGLRenderer} deps.renderer
 * @param {number} [deps.dim]    how much the view outside is darkened (0–1)
 */
export function createHaloSpotlight({ THREE, renderer, dim = 0.45 }) {
  const mask = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  })
  /** S-3 — one mask per source material, carrying its cut-out. */
  const masks = new WeakMap()
  function maskFor(src) {
    if (!src) return mask
    let m = masks.get(src)
    if (!m) { m = mask.clone(); masks.set(src, m) }
    const map = src.map ?? null
    const alphaMap = src.alphaMap ?? null
    // a cut-out keeps its threshold; a blended texture is cut at half
    const alphaTest = src.alphaTest > 0 ? src.alphaTest : (src.transparent && (map || alphaMap) ? 0.5 : 0)
    const side = src.side ?? THREE.DoubleSide
    if (m.map !== map || m.alphaMap !== alphaMap || m.alphaTest !== alphaTest || m.side !== side) {
      m.map = map; m.alphaMap = alphaMap; m.alphaTest = alphaTest; m.side = side
      m.needsUpdate = true
    }
    return m
  }
  const shade = new THREE.ShaderMaterial({
    uniforms: { uDim: { value: dim } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform float uDim; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, uDim); }',
    transparent: true, depthWrite: false, depthTest: false,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shade)
  quad.frustumCulled = false
  const quadScene = new THREE.Scene()
  quadScene.add(quad)
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)

  let stencil = null
  function hasStencil() {
    if (stencil === null) stencil = !!renderer.getContext?.()?.getContextAttributes?.()?.stencil
    return stencil
  }

  /**
   * What the object draws: its meshes (masked), and anything else it draws
   * (lines, points, sprites: hidden for the mask pass). None when an ancestor
   * is hidden, since then nothing is drawn (the fresh check's N-4).
   */
  function partsOf(object) {
    const meshes = [], others = []
    for (let a = object.parent; a; a = a.parent) if (a.visible === false) return { meshes, others }
    object.traverseVisible((o) => {
      if (o.isMesh && !o.isLineSegments2 && !o.isLine2 && o.geometry) meshes.push(o)
      else if (o.isMesh || o.isLine || o.isPoints || o.isSprite) others.push(o)
    })
    return { meshes, others }
  }

  /**
   * @param {import('three').Camera} camera
   * @param {import('three').Object3D|null} object
   * @param {import('three').Object3D[]} [overlays]  drawn again over the dimming
   * @returns {boolean} whether the shape was dimmed around
   */
  function draw(camera, object, overlays = []) {
    if (!object || !camera || !hasStencil()) return false
    const { meshes, others } = partsOf(object)
    if (!meshes.length) return false

    const autoClear = renderer.autoClear
    const shadowAuto = renderer.shadowMap.autoUpdate
    const materials = meshes.map((m) => m.material)
    try {
      renderer.autoClear = false
      renderer.shadowMap.autoUpdate = false
      try {
        // 1. the mask: the object alone, in its whole shape
        meshes.forEach((m) => { m.material = Array.isArray(m.material) ? m.material.map(maskFor) : maskFor(m.material) })
        for (const o of others) o.visible = false
        renderer.clearStencil()
        renderer.render(object, camera)
      } finally {
        meshes.forEach((m, i) => { m.material = materials[i] })
        for (const o of others) o.visible = true
      }
      // 2. the dimming, outside the mask
      renderer.render(quadScene, quadCamera)
      // 3. the outline, at full brightness over it
      for (const o of overlays) if (o?.visible) renderer.render(o, camera)
    } finally {
      renderer.autoClear = autoClear
      renderer.shadowMap.autoUpdate = shadowAuto
    }
    return true
  }

  return { draw, hasStencil }
}
