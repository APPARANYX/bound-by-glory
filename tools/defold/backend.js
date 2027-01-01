// Installed after dmloader and before EngineLoader.load in comparison pages only.
function observeBackend(build) {
  const options = new URLSearchParams(location.search);
  const requested = options.get('graphicsAdapter') || 'auto';
  const stats = options.get('graphicsStats') !== '0';
  const record = {
    ...build,
    requested,
    adapters: [],
    actual: null,
    firstFrame: false,
    webgpuProbe: null,
    fallbackReason: null,
    error: null
  };
  let timer;
  function fail(reason) {
    if (record.error) return;
    clearTimeout(timer);
    record.error = String(reason);
    const card = document.createElement('div');
    card.id = 'braid-graphics-error';
    card.setAttribute?.('role', 'alert');
    card.style.cssText =
      'position:fixed;inset:8% 4% auto;z-index:2147483647;background:#191f20;color:white;padding:1em;' +
      'font:14px/1.45 monospace;max-height:74vh;overflow:auto;overflow-wrap:anywhere;white-space:pre-wrap;' +
      'box-sizing:border-box;touch-action:pan-y;user-select:text;-webkit-user-select:text';
    // Keep the original on record.error. Omit the CI checkout path on narrow screens.
    const message = record.error.replace(/\/home\/runner\/work\/defold\/defold\/(?:[\w.-]+\/)*/g, '');
    const title = record.firstFrame ? 'Runtime error' : stats ? 'Graphics startup stopped' : 'Engine stopped';
    const lines = [
      'BRAID · ' + title + ' · ' + build.sha.slice(0, 8),
      [record.actual || 'unconfirmed', build.graphicsPreset, 'requested ' + requested, build.variant].join(
        ' · '
      ),
      message
    ];
    const texture = record.textures;
    if (texture) {
      lines.push(
        'ASTC writes ' + (texture.astcWrites ?? '?') + ' · PNG ' + texture.png + ' · ' + texture.mode
      );
    }
    if (!record.actual && !record.firstFrame && requested === 'webgpu')
      lines.push('Try the WebGL control in a WebGL 2 browser.');
    card.textContent = lines.join('\n');
    document.body.appendChild(card);
  }
  CUSTOM_PARAMETERS.start_error = fail;
  CUSTOM_PARAMETERS.unsupported_webgl_callback = () => fail('No supported graphics adapter.');
  if (!['auto', 'webgpu', 'opengl', 'opengles'].includes(requested)) {
    fail('Unknown graphicsAdapter option.');
    return;
  }
  if (requested !== 'auto') CUSTOM_PARAMETERS.engine_arguments.push('--graphics-adapter=' + requested);
  // R4 timing arms retain only the startup identity handshake. No texture
  // observers, performance HUD or memory sampler in the measured traversal.
  if (!stats && options.get('graphicsIdentity') !== '1') return;
  const mem = options.get('mem') === '1';
  const perf = options.get('perf') === '1';
  record.observations = stats ? (mem ? 'resources' : 'diagnostics') : !mem && !perf ? 'identity' : 'mixed';
  if (options.get('graphicsIdentity') === '1') {
    // Only pin the renderer options. Do not include unrelated query values.
    record.standardTextures =
      !options.get('ktxFault') && ['ktx2', 'ktxEdges', 'ktxTerrain'].every(k => options.get(k) !== '0');
  }
  window.braidGraphics = record;
  // Observe only contexts the engine obtains on its own surface. Never ask a WebGPU canvas for GL.
  const canvas = document.getElementById('canvas');
  const get = canvas.getContext;
  let context;
  const textures = stats && build.textureMode === 'astc4x4+png';
  // Count API calls on the engine's own GL context / configured WebGPU queue.
  // These are submitted writes, distinct from Lua resource creation and GPU completion.
  let writes = null,
    activeDevice;
  canvas.addEventListener?.('webglcontextrestored', () => {
    if (writes !== null) writes = 0;
  });
  const observed = new WeakSet();
  function observe(target, method, after) {
    if (!target || observed.has(target) || typeof target[method] !== 'function') return false;
    const original = target[method];
    const wrapper = function (...args) {
      const result = original.apply(this, args);
      try {
        after(...args);
      } catch {
        record.uploadObservationError = true;
      }
      return result;
    };
    try {
      target[method] = wrapper;
    } catch {
      return false;
    }
    if (target[method] !== wrapper) return false;
    observed.add(target);
    return true;
  }
  function observeSurface(surface, type) {
    if (type === 'webgl2') {
      if (
        observe(surface, 'compressedTexImage2D', (_target, _level, format) => {
          if (format === 0x93b0) writes++;
        })
      )
        writes = 0;
    } else if (type === 'webgpu') {
      observe(surface, 'configure', ({ device }) => {
        if (activeDevice === device) return;
        activeDevice = device;
        writes = null;
        record.deviceASTC = device.features.has('texture-compression-astc');
        if (
          observe(device.queue, 'writeTexture', destination => {
            if (device === activeDevice && destination.texture.format === 'astc-4x4-unorm') writes++;
          })
        )
          writes = 0;
      });
    }
  }
  if (textures) {
    let badge;
    const fault = options.get('ktxFault') || '';
    window.braidTextureStats = (family, mode, packed, png, reason, fps) => {
      if (!record.actual || record.error) return;
      if (record.engine.family !== family && family !== 'unknown') return fail('Texture adapter mismatch.');
      const submitted = record.uploadObservationError ? null : writes;
      record.textures = { family, mode, packed, png, reason, astcWrites: submitted, fault };
      if (options.get('perf') !== '1') return;
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'braid-texture-status';
        badge.style.cssText =
          'position:fixed;z-index:9998;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 12%);background:#101711e8;color:#f7dda6;font:600 12px/1.5 monospace;text-align:center;padding:4px 9px;border-radius:4px;pointer-events:none;white-space:pre';
        document.body.appendChild(badge);
      }
      const api = record.actual === 'webgpu' ? 'WebGPU' : 'WebGL 2';
      badge.textContent =
        api +
        ' · ' +
        (fps || '…') +
        ' FPS · ' +
        build.sha.slice(0, 8) +
        '\nASTC writes ' +
        (submitted ?? '?') +
        ' · PNG ' +
        png +
        (reason ? ' · ' + reason : '') +
        (fault ? ' [test]' : '');
    };
  }
  canvas.getContext = function (type, ...args) {
    const result = get.call(this, type, ...args);
    if (result) {
      context = type;
      if (textures) observeSurface(result, type);
    }
    return result;
  };
  CUSTOM_PARAMETERS.start_success = () => {
    // This callback precedes main(). A positive loader probe is not a selected adapter.
    record.webgpuProbe = Module.hasWebGPUSupport?.() ?? null;
    timer = setTimeout(() => fail('No confirmed first draw within 60 seconds of engine startup.'), 60000);
  };
  window.braidGraphicsInit = info => {
    if (record.error) return;
    record.engine = info;
    record.adapters = info.adapters;
    record.context = context;
    const gl = name => name === 'opengl' || name === 'opengles';
    const dual = build.graphicsPreset === 'dual';
    if (
      info.sha !== build.sha ||
      info.variant !== build.variant ||
      info.preset !== build.graphicsPreset ||
      info.version !== '1.14.2'
    )
      return fail('Engine and page build identities differ.');
    if (
      !info.adapters.includes(info.family) ||
      !info.adapters.some(gl) ||
      info.adapters.includes('webgpu') !== dual
    )
      return fail('Unexpected engine adapter list.');
    if (requested !== 'auto' && requested !== info.family) return fail('Forced adapter mismatch.');
    if (gl(info.family) && context === 'webgl2') record.actual = 'webgl2';
    else if (info.family === 'webgpu' && context === 'webgpu') record.actual = 'webgpu';
    else return fail('Unconfirmed WebGL 2 or WebGPU context.');
    if (dual && requested === 'auto' && record.actual === 'webgl2') {
      if (record.webgpuProbe === null) return fail('Missing WebGPU loader result.');
      // A failed device creation needs separate corroboration in the captured engine log.
      record.fallbackReason = record.webgpuProbe ? 'webgpu-probed-but-not-selected' : 'webgpu-unavailable';
    }
  };
  window.braidGraphicsFrame = () => {
    if (!record.actual || record.error) return;
    clearTimeout(timer);
    record.firstFrame = true;
    console.info('BRAID graphics', JSON.stringify(record));
  };
}
