// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Tony Parisi / Metatron Studio. See LICENSE in repo root.
/**
 * halo-spotlight.js — while an object's halo is open, the view outside the
 * object's own shape is dimmed and the object stays bright
 * (devtasks/PREBRIEF-halos-2.md §13.2, the operator's DEV note: the halo acts
 * on the whole object, not on the point that was clicked).
 *
 * Drawn after each frame, over what the stage has just rendered:
 * 1. the object's meshes mark the stencil buffer, with no colour and no depth
 *    test, so its WHOLE shape is marked, even where something stands in front
 *    of it (the operator, ~20:24 PT);
 * 2. one quad over the view dims wherever the stencil is not marked;
 * 3. the overlays (the selection outline) are drawn again, over the dimming.
 *
 * `draw` answers false when it can't (no stencil buffer, nothing drawn in the
 * object): the halo then keeps its soft circle.
 */

/**
 * @param {object} deps
 * @param {typeof import('three')} deps.THREE
 * @param {import('three').WebGLRenderer} deps.renderer
 * @param {import('three').Scene} deps.scene
 * @param {number} [deps.dim]    how much the view outside is darkened (0–1)
 * @param {number} [deps.layer]  a camera layer used only for the mask pass
 */
export function createHaloSpotlight({ THREE, renderer, scene, dim = 0.45, layer = 31 }) {
  const mask = new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
  })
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

  /** The meshes that draw the object (not lines, not the outline's thick lines). */
  function meshesOf(object) {
    const out = []
    object.traverseVisible((o) => { if (o.isMesh && !o.isLineSegments2 && !o.isLine2 && o.geometry) out.push(o) })
    return out
  }

  /**
   * @param {import('three').Camera} camera
   * @param {import('three').Object3D|null} object
   * @param {import('three').Object3D[]} [overlays]  drawn again over the dimming
   * @returns {boolean} whether the shape was dimmed around
   */
  function draw(camera, object, overlays = []) {
    if (!object || !camera || !hasStencil()) return false
    const meshes = meshesOf(object)
    if (!meshes.length) return false

    const autoClear = renderer.autoClear
    const shadowAuto = renderer.shadowMap.autoUpdate
    const background = scene.background
    const override = scene.overrideMaterial
    const cameraMask = camera.layers.mask
    const had = meshes.map((m) => m.layers.isEnabled(layer))
    try {
      renderer.autoClear = false
      renderer.shadowMap.autoUpdate = false
      try {
        // 1. the mask: only the object's meshes, in its whole shape
        for (const m of meshes) m.layers.enable(layer)
        camera.layers.set(layer)
        scene.background = null
        scene.overrideMaterial = mask
        renderer.clearStencil()
        renderer.render(scene, camera)
      } finally {
        scene.overrideMaterial = override
        scene.background = background
        camera.layers.mask = cameraMask
        meshes.forEach((m, i) => { if (!had[i]) m.layers.disable(layer) })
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
