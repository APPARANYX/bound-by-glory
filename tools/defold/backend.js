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
      'position:fixed;inset:10% 6% auto;z-index:2147483647;background:#191f20;color:white;padding:1.5em;font:16px/1.5 sans-serif';
    card.textContent =
      'BRAID graphics check stopped. ' +
      record.error +
      ' Try the WebGL control in a WebGL 2 browser with hardware acceleration enabled.';
    document.body.appendChild(card);
  }
  CUSTOM_PARAMETERS.start_error = fail;
  CUSTOM_PARAMETERS.unsupported_webgl_callback = () => fail('No supported graphics adapter.');
  if (!['auto', 'webgpu', 'opengl', 'opengles'].includes(requested)) {
    fail('Unknown graphicsAdapter option.');
    return;
  }
  if (requested !== 'auto') CUSTOM_PARAMETERS.engine_arguments.push('--graphics-adapter=' + requested);
  if (!stats) return;
  window.braidGraphics = record;
  // Observe only contexts the engine obtains on its own surface. Never ask a WebGPU canvas for GL.
  const canvas = document.getElementById('canvas');
  const get = canvas.getContext;
  let context;
  canvas.getContext = function (type, ...args) {
    const result = get.call(this, type, ...args);
    if (result) context = type;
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
