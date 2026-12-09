import {icon} from './app-icons.js';
import {updateMarkup} from './update-markup.js';
export function mountConverterShell({brand='Chomp',includeEditor=true}={}){
document.querySelector('#app').innerHTML = `
<div class="titlebar"><button id="sidebar-toggle" type="button" aria-controls="app-sidebar" aria-expanded="true" aria-label="Collapse sidebar" title="Collapse sidebar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg></button><img hidden draggable="false" data-brand-image alt=""><span>${brand}</span></div>
<div class="app-shell">
  <aside class="sidebar" id="app-sidebar">
    <div class="sidebar-brand brand"><img hidden draggable="false" data-brand-image class="brand-mark" alt=""><strong>${brand}</strong></div>
    <div class="sidebar-caption">TOOLS</div>
    <nav class="tool-nav" aria-label="Image tools">
      <button type="button" data-workspace="compress">${icon('layers')}<span>Compress</span></button>
      <button type="button" data-workspace="convert">${icon('arrow')}<span>Convert</span></button>
      <button type="button" class="active" data-workspace="vectorize">${icon('spark')}<span>Vectorize</span></button>
      <button type="button" data-workspace="metadata">${icon('shield')}<span>Metadata</span></button>
      <button type="button" data-workspace="video">${icon('video')}<span>Video</span></button>
      <button type="button" id="studio-open">${icon('image')}<span>Chomp Studio</span><small class="brand-version studio-beta-mark" title="Chomp Studio Beta" aria-label="Beta">β</small></button>
    </nav>
    <div class="sidebar-divider"></div>
    <div class="files-heading"><span class="sidebar-caption">YOUR FILES</span><span id="count" class="files-count">0</span></div>
    <div id="queue" class="queue" aria-label="Image queue"></div>
    <div class="sidebar-buttons">
      <button type="button" id="add-sidebar" class="add-more">${icon('upload')} Add more images</button>
      <button type="button" id="add-folder" class="add-folder">${icon('folder')} Add folder</button>
    </div>
    <div class="queue-footer"><span id="total">No images added yet</span><button id="clear" class="text-button" disabled>Clear all</button></div>
    <div class="sidebar-updates"><button id="updates-open" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m9.5 3-.6 2.4-2 .9-2.1-1.2-2.5 4.3 2.1 1.4v2.4l-2.1 1.4 2.5 4.3 2.1-1.2 2 .9.6 2.4h5l.6-2.4 2-.9 2.1 1.2 2.5-4.3-2.1-1.4v-2.4l2.1-1.4-2.5-4.3-2.1 1.2-2-.9-.6-2.4z"/><circle cx="12" cy="12" r="3"/></svg><span>Settings</span><span id="update-indicator" role="status" hidden>Update</span></button><span id="app-version">v2.5.2</span></div>
  </aside>
  <main class="main-content" id="processing-workspace">
    <header class="intro"><h1 id="workspace-title">Compress</h1><div class="header-actions"><button type="button" class="button secondary" id="new-batch" hidden>Clear all</button><button type="button" class="button secondary" id="add">${icon('upload')} Add images</button></div></header>
    <div class="workspace">
      <div class="center-column">
        <section class="preview-panel" aria-label="Image comparison">
          <header class="preview-heading"><div><strong>Preview</strong><span id="selected-name" class="selected-filename"></span></div><div class="preview-heading-right"><span id="preview-badge" class="format-badge">SVG · transparent</span><span id="preview-status">Ready</span></div></header>
          <div id="provenance-banner" class="provenance-banner" hidden>
            <span class="provenance-icon">${icon('shield')}</span><div class="provenance-copy"><strong id="provenance-label">Metadata found</strong><span id="provenance-detail"></span></div>
            <div class="provenance-actions"><button type="button" id="provenance-info" aria-label="About image metadata" aria-describedby="provenance-tooltip">ⓘ</button>
            <div role="tooltip" id="provenance-tooltip">Metadata can include camera settings, location, timestamps, editing information and descriptions. Chomp's raster exports re-encode images and generally omit source metadata. Keep originals, especially for Content Credentials. This scan does not verify signatures, detect SynthID or guarantee that every metadata field was found.</div></div>
          </div>
          <div class="preview-stage" id="preview-stage">
            <div class="preview-image-wrap result-image" id="result-layer"><img id="result-img" alt="Processed image preview" hidden><img id="vector-source-overlay" class="vector-source-overlay" alt="" aria-hidden="true" hidden></div>
            <div class="preview-image-wrap original-image" id="original-layer"><img id="original-img" alt="Original image preview" hidden></div>
            <div id="comparison-line" class="comparison-line"></div><div id="comparison-handle" class="comparison-handle" aria-hidden="true">‹ ›</div>
            <span class="preview-chip before-chip">ORIGINAL</span><span class="preview-chip after-chip" id="preview-after-label">VECTOR</span>
            <input type="range" min="0" max="100" value="40" id="compare-slider" class="compare-slider" aria-label="Compare original and processed image">
            <button id="drop" class="dropzone" type="button"><span class="upload-icon">${icon('upload')}</span><strong>Drop media or folders here</strong><span><b>Browse files</b></span><span class="drop-note">Images, videos, EPS, AI and PDF</span></button>
            <div id="empty-note" class="empty-note"><span>Drop media or documents to get started</span></div>
      <div id="video-preview" class="video-preview" hidden><span class="video-preview-icon">${icon('video')}</span><strong id="video-preview-name">Video</strong><span id="video-preview-info"></span></div>
          </div>
          <footer class="preview-footer"><span class="image-metadata">${icon('image')}<span id="stage-caption">Select an image to see its preview</span></span><div class="preview-actions"><button type="button" id="vector-edit-open" class="vector-edit-open" hidden>Edit shapes</button><div class="preview-zoom" aria-label="Preview zoom"><button type="button" id="zoom-out" aria-label="Zoom out">−</button><button type="button" id="zoom-fit" title="Fit preview"><span id="zoom-value">100%</span></button><button type="button" id="zoom-in" aria-label="Zoom in">+</button><button type="button" id="zoom-pan" aria-pressed="false" title="Drag image to pan">Pan</button></div><div class="preview-switch"><button type="button" id="compare-view" class="selected">Compare</button><button type="button" id="result-view">Result only</button></div></div></footer>
          <div id="vector-edit-toolbar" class="vector-edit-toolbar" hidden>
            <span id="vector-edit-label" class="vector-edit-label">Select a shape</span>
            <label for="vector-shape-color">Fill</label>
            <input type="color" id="vector-shape-color" aria-label="Selected shape color" value="#000000" disabled>
            <input type="text" id="vector-shape-hex" class="vector-shape-hex" aria-label="Exact fill hex color" maxlength="7" autocomplete="off" spellcheck="false" value="#000000" disabled>
            <button type="button" id="vector-delete-shape" disabled>Remove</button>
            <button type="button" id="vector-move-mode" aria-pressed="false" disabled>Move</button>
            <label class="vector-match-option" for="vector-snap-toggle"><input id="vector-snap-toggle" type="checkbox" checked disabled> Snap + guides</label>
            <button type="button" id="vector-point-mode" aria-pressed="false" disabled>Points</button>
            <button type="button" id="vector-add-point" aria-pressed="false" disabled>Insert point</button>
            <button type="button" id="vector-remove-point" disabled>Delete point</button>
            <button type="button" id="vector-straight" disabled>Straight</button>
            <button type="button" id="vector-curve" disabled>Curve</button>
            <label class="vector-match-option" for="vector-match-colors"><input id="vector-match-colors" type="checkbox"> All matching colors</label>
            <div class="vector-edit-spacer"></div>
            <button type="button" id="vector-undo" disabled>Undo</button>
            <button type="button" id="vector-redo" disabled>Redo</button>
            <button type="button" id="vector-reset" disabled>Reset</button>
            <button type="button" id="vector-optimize" disabled>Optimize</button>
            <button type="button" id="vector-eyedropper" aria-pressed="false" disabled>Pick color</button>
            <button type="button" id="vector-done" class="vector-edit-done">Done</button>
          </div>
          <div id="vector-palette" class="vector-palette" hidden>
            <span class="vector-palette-title">Colors</span>
            <div id="vector-palette-swatches" class="vector-palette-swatches" aria-label="Vector artwork colors"></div>
          </div>
          <div id="vector-inspector" class="vector-inspector" hidden>
            <div class="vector-inspector-header">
              <strong>Shapes</strong>
              <label><input type="checkbox" id="vector-only-small"> Small only</label>
              <span id="vector-inspector-count">0</span>
              <button type="button" id="vector-shape-prev" title="Previous shape" aria-label="Previous shape">‹</button>
              <button type="button" id="vector-shape-next" title="Next shape" aria-label="Next shape">›</button>
              <button type="button" id="vector-shape-focus" disabled>Zoom to</button>
            </div>
            <div id="vector-inspector-list" class="vector-inspector-list" role="listbox" aria-label="Editable vector shapes"></div>
            <div class="vector-inspector-footer">
              <span id="vector-inspector-page">1 / 1</span>
              <button type="button" id="vector-inspector-back" aria-label="Previous page">Previous</button>
              <button type="button" id="vector-inspector-forward" aria-label="Next page">Next</button>
              <span id="vector-point-help" hidden>Drag points or curve handles to refine the selected path.</span>
              <label class="vector-overlay-label"><input id="vector-overlay-toggle" type="checkbox"> Source overlay</label>
              <input id="vector-overlay-opacity" type="range" min="0" max="80" step="5" value="30" aria-label="Source overlay opacity" disabled>
              <output id="vector-overlay-percent">30%</output>
            </div>
          </div>
        </section>
        <div class="metrics"><div class="metric"><span>Original</span><strong id="metric-original">—</strong>${icon('image')}</div><div class="metric"><span>Output</span><strong id="metric-output">—</strong>${icon('folder')}</div><div class="metric"><span>Difference</span><strong id="metric-savings">—</strong>${icon('layers')}</div></div>
      </div>
      <aside class="settings-panel">
        <div class="settings-scroll"><h2 id="settings-title">Vector settings</h2>
          <fieldset id="settings"><section id="processing-presets" class="processing-presets"><div class="preset-heading"><strong>Presets</strong><button id="preset-manage" type="button" title="Manage personal presets">Manage</button></div><button id="preset-wizard" type="button" class="preset-wizard-launch">＋ Build a workflow</button><div class="preset-quick"><select id="preset-select" aria-label="Personal processing preset"><option value="">Choose a preset…</option></select><button id="preset-save" type="button" title="Save current procedure">＋</button></div><p id="preset-summary" class="hint">Save your current settings to reuse them in one click.</p></section>
            <div id="image-format-controls"><label class="field-label" for="format">Image output format</label>
            <div class="format-control"><span class="format-icon">${icon('spark')}</span><select id="format"><option value="original">Keep original format</option><option value="webp">WebP</option><option value="jpg">JPEG</option><option value="png">PNG (lossless)</option><option value="avif">AVIF</option><option value="ico">ICO — Windows icon</option><option value="svg" selected>SVG — editable paths</option></select></div>
            <p id="format-hint" class="hint" hidden></p></div>
            <section id="video-controls" class="settings-section" hidden>
              <h3>Video compression</h3>
              <label class="field-label" for="video-preset">Compression</label>
              <select id="video-preset"><option value="small">Small file · 720p</option><option value="balanced" selected>Balanced · 1080p</option><option value="quality">Better quality · 1080p</option></select>
              <label class="field-label" for="video-codec">Video codec</label>
              <select id="video-codec"><option value="h264">H.264 · compatibility</option><option value="hevc">H.265 / HEVC · efficiency</option><option value="av1">AV1 · modern</option><option value="vp9">VP9 · web</option><option value="gif">Animated GIF</option></select>
              <label class="field-label" for="video-format">Container</label>
              <select id="video-format"><option value="mp4">MP4</option><option value="mkv">MKV</option><option value="mov">MOV</option><option value="webm">WebM</option><option value="gif">GIF</option></select>
            </section>
            <section id="trace-controls" class="settings-section">
              <label class="field-label" for="trace-detail">Tracing detail</label>
              <select id="trace-detail" class="visually-hidden"><option value="simple">Simple</option><option value="balanced" selected>Balanced</option><option value="detailed">Detailed</option></select>
              <div class="presets trace-presets" aria-label="Tracing detail"><button type="button" data-trace="simple">Simple</button><button type="button" class="selected" data-trace="balanced">Balanced</button><button type="button" data-trace="detailed">Detailed</button></div>
              <details id="trace-advanced" class="trace-advanced">
                <summary>Advanced tracing</summary>
                <div class="advanced-fields">
                  <label class="field-label" for="trace-mode">Artwork type</label>
                  <select id="trace-mode"><option value="auto">Auto detect</option><option value="logo">Logo &amp; text</option><option value="artwork">Illustration</option></select>
                  <label class="field-label" for="trace-colors">Colors</label>
                  <select id="trace-colors"><option value="0">Auto</option><option value="2">2</option><option value="4">4</option><option value="8">8</option><option value="12">12</option><option value="16">16</option><option value="24">24</option><option value="32">32</option></select>
                  <div class="label-row"><label class="field-label" for="trace-smoothing">Curve smoothing</label><output id="trace-smoothing-value">50</output></div>
                  <input type="range" id="trace-smoothing" min="0" max="100" value="50">
                  <div class="range-labels"><span>Precise</span><span>Smoother</span></div>
                  <div class="label-row"><label class="field-label" for="trace-corners">Sharp corners</label><output id="trace-corners-value">50</output></div>
                  <input type="range" id="trace-corners" min="0" max="100" value="50">
                  <div class="range-labels"><span>Softer</span><span>Sharper</span></div>
                  <div class="label-row"><label class="field-label" for="trace-cleanup">Noise cleanup</label><output id="trace-cleanup-value">50</output></div>
                  <input type="range" id="trace-cleanup" min="0" max="100" value="50">
                  <div class="range-labels"><span>Keep small details</span><span>Remove specks</span></div>
                  <label class="field-label" for="trace-resolution">Tracing resolution</label>
                  <select id="trace-resolution"><option value="standard">Standard</option><option value="high">High fidelity (slower)</option></select>
                  <button type="button" id="trace-reset" class="text-button trace-reset">Reset advanced settings</button>
                </div>
              </details>
              
            </section>
            <section id="metadata-controls" class="settings-section" hidden>
              <h3>Recorded camera and lens</h3><dl id="metadata-capture" class="metadata-capture"></dl>
              <p class="hint">Read from original EXIF. These values are retained for comparison.</p>
              <details id="metadata-corrections" class="trace-advanced">
                <summary>Camera and lens corrections</summary>
                <div class="advanced-fields">
                  <p class="hint">Enter corrected or missing information. Saved values are user edits, not proof of capture.</p>
                  <label class="field-label" for="metadata-iphone">iPhone model reference</label><select id="metadata-iphone"><option value="">Choose model</option></select>
                  <label class="field-label" for="metadata-lens">Camera reference</label><select id="metadata-lens"><option value="">Choose camera</option></select>
                  <button type="button" id="metadata-apply-model" class="text-button">Apply model and camera</button>
                  <p class="hint">Camera categories are descriptive labels, not exact Apple EXIF lens strings. Enter the recorded focal length and aperture manually.</p>
                  <label class="field-label" for="meta-cameraMake">Manufacturer</label><input id="meta-cameraMake" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraModel">Camera model</label><input id="meta-cameraModel" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraLensMake">Lens manufacturer</label><input id="meta-cameraLensMake" type="text" maxlength="256" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraLensModel">Lens model</label><input id="meta-cameraLensModel" type="text" maxlength="512" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraFocalLength">Focal length (mm)</label><input id="meta-cameraFocalLength" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraFocalLength35mm">35 mm equivalent (mm)</label><input id="meta-cameraFocalLength35mm" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraAperture">Aperture (f-number)</label><input id="meta-cameraAperture" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraExposure">Exposure (seconds)</label><input id="meta-cameraExposure" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraISO">ISO</label><input id="meta-cameraISO" type="text" maxlength="32" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraCaptured">Capture date and time</label><input id="meta-cameraCaptured" type="text" maxlength="80" placeholder="Not specified">
                  <label class="field-label" for="meta-cameraOffset">Time zone</label><input id="meta-cameraOffset" type="text" maxlength="16" placeholder="Not specified">
                  <button type="button" id="metadata-clear-corrections" class="text-button">Clear corrections</button>
                </div>
              </details>
              <h3>Descriptive metadata</h3>
              <button type="button" id="metadata-import" class="text-button">Import XMP sidecar</button>
              <label class="field-label" for="meta-title">Title</label><input id="meta-title" type="text" maxlength="512">
              <label class="field-label" for="meta-description">Description</label><textarea id="meta-description" maxlength="4096" rows="4"></textarea>
              <label class="field-label" for="meta-creator">Creator / credit</label><input id="meta-creator" type="text" maxlength="512">
              <label class="field-label" for="meta-copyright">Copyright</label><input id="meta-copyright" type="text" maxlength="512">
              <label class="field-label" for="meta-keywords">Keywords (comma-separated)</label><input id="meta-keywords" type="text" maxlength="2048">
              <label class="field-label" for="meta-rating">Rating</label><select id="meta-rating"><option value="">Not set</option><option>0</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select>
              <p class="hint">Save an XMP sidecar for photo catalogs, or a JPEG copy with edited EXIF. Source files remain unchanged.</p>
              <button type="button" id="metadata-save-embedded" class="button secondary">Save JPEG with edited EXIF</button>
              <p class="hint">JPEG copy retains compressed image data and unrelated metadata. Blank fields keep existing tags; title, keywords and rating are XMP-only. Signed provenance files are not edited.</p>
            </section>
            <div class="settings-section" id="background-section">
              <label class="toggle-row"><span><strong>Remove background</strong></span><input id="remove-bg" type="checkbox" role="switch"><span class="switch"></span></label>
              <div id="background-controls" hidden>
                <fieldset class="bg-scope"><legend class="field-label">Removal area</legend>
                  <label class="bg-mode-option"><input type="radio" name="bg-mode" value="edges" checked><span>Edges only</span></label>
                  <label class="bg-mode-option"><input type="radio" name="bg-mode" value="all"><span>Everywhere</span></label>
                </fieldset>
                <p id="bg-mode-hint" class="hint">Outside edges only</p>
                <div class="background-picker">
                  <label class="field-label" for="bg-color-source">Background color</label>
                  <select id="bg-color-source"><option value="auto">Auto detect</option><option value="manual">Choose color</option></select>
                  <div id="bg-manual-controls" hidden>
                    <input type="color" id="bg-color" value="#ffffff" aria-label="Background color to remove"><button type="button" id="bg-pick-source" class="bg-pick-source">Pick from image</button>
                    <span>Selected color</span>
                  </div>
                </div>
                <div class="label-row"><label for="bg-tolerance" class="field-label">Color tolerance</label><output id="bg-value">28</output></div>
                <input id="bg-tolerance" type="range" min="0" max="100" value="28"><div class="range-labels"><span>Precise</span><span>More aggressive</span></div>
              </div>
            </div>
            <section class="settings-section" id="compression-controls">
              <div class="label-row"><label class="field-label" for="quality">Quality</label><output id="quality-value">80<span>%</span></output></div>
              <input id="quality" type="range" min="1" max="100" value="80"><div class="range-labels"><span>Smaller file</span><span>More detail</span></div>
              <div class="presets"><button type="button" data-quality="60">Smallest</button><button type="button" class="selected" data-quality="80">Balanced</button><button type="button" data-quality="92">Best quality</button></div>
            </section>
            <section class="settings-section" id="advanced-settings"><h3>Options</h3><div id="document-options"><label class="toggle-row"><span><strong>Extract PDF pictures</strong><small>Extract embedded pictures; if none exist, import visible page artwork (SVG when possible). PDF-only selections work automatically.</small></span><input id="pdf-import-toggle" type="checkbox" role="switch"><span class="switch"></span></label><p class="hint" id="pdf-pending-note" hidden></p></div>
              <div id="limit-section"><label class="toggle-row"><span><strong>Maximum file size</strong></span><input id="limit-size" type="checkbox" role="switch"><span class="switch"></span></label>
              <div id="limit-options" hidden><label class="field-label" for="max-bytes">Maximum per image</label><div class="size-input"><input id="max-bytes" type="number" min="0.001" step="any" value="500"><select id="size-unit" aria-label="File size unit"><option value="1024">KB</option><option value="1048576">MB</option></select></div></div></div>
              <div id="resize-section"><div class="mini-divider"></div><label class="toggle-row"><span><strong>Resize images</strong></span><input id="resize" type="checkbox" role="switch"><span class="switch"></span></label>
              <div id="resize-options" hidden><label class="field-label" for="resize-mode">Resize method</label><select id="resize-mode"><option value="edge">Limit long edge</option><option value="fit">Fit inside dimensions</option><option value="pad">Exact size · transparent padding</option><option value="crop">Exact size · center crop</option><option value="stretch">Exact size · stretch</option></select><div id="resize-edge"><label class="field-label" for="max-size">Maximum long edge</label><div class="number-wrap"><input id="max-size" type="number" min="64" max="32768" value="2400" step="1"><span>px</span></div></div><div id="resize-dimensions" hidden><label>Width (px)<input id="target-width" type="number" min="1" max="32768" value="1080"></label><label>Height (px)<input id="target-height" type="number" min="1" max="32768" value="1080"></label><small>Fit keeps proportions; exact-size modes may upscale.</small></div></div></div>
            </section>
            <section id="quick-panel" class="settings-section quick-panel" hidden><div class="quick-heading"><h3>Folder processing</h3><span id="folder-count"></span></div><p id="source-folders"></p><fieldset id="folder-modes"><label class="mode-option"><input type="radio" name="folder-mode" value="copy" checked><span><strong>Duplicate folder</strong><small>Keep other files untouched</small></span></label><label class="mode-option"><input type="radio" name="folder-mode" value="images"><span><strong>Media only</strong><small>Keep subfolders</small></span></label><label class="mode-option"><input type="radio" name="folder-mode" value="replace"><span><strong>Replace images</strong><small>Videos cannot be replaced</small></span></label></fieldset></section>
          </fieldset>
        </div>
        <div class="settings-footer">
          <div id="output-controls"><span class="destination-label">Save files to</span><button id="folder" class="folder-button">${icon('folder')}<span id="folder-label">Choose output folder</span><span class="folder-arrow">⌄</span></button><p class="hint" id="output-hint" hidden></p></div>
          <p id="replace-warning" class="replace-warning" hidden>Original images will be overwritten. Videos and icons are not eligible for in-place replacement.</p>
          <div class="action-area"><div id="progress-wrap" hidden><div class="progress-label"><span id="progress-text">Preparing…</span><span id="progress-count"></span></div><progress id="progress" max="100" value="0"></progress></div>
            <button id="compress" class="button primary" disabled>Export SVGs ${icon('arrow')}</button><button id="cancel" class="button cancel" hidden>Stop</button><p class="action-note" id="action-note"></p></div>
        </div>
      </aside>
    </div>
    <section id="summary" class="summary" hidden aria-live="polite"></section>
    <div id="notice" role="status" aria-live="polite"></div>
  </main>
  ${updateMarkup}
</div>`;

  document.getElementById('studio-open').hidden=!includeEditor;
}
