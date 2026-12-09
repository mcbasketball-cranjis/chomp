import {mountPresetWizard} from './preset-wizard.js';
import {recipeFields,workspaces as presetWorkspaces,cleanRecipe,parseRecipes,presetSummary,mediaRules,matchesRecipe} from './processing-presets.js';
import { decodeSvgBitmap } from './svg-input.js';
import { decodeIco } from './ico.js';
import { inspectMetadata } from './metadata-inspect.js';
import { readCameraMetadata } from './camera-metadata.js';
import { parseSidecar } from './metadata-import.js';
import { iphoneModels } from './iphone-models.js';
import { normalizeTraceOptions } from './trace-options.js';
import { snapShapeTranslation } from './vector-snap.js';
import { vectorPathBounds, vectorPathPoints, moveVectorPathPoint,
  nearestVectorPathSegment, insertVectorPathPoint, deleteVectorPathPoint,
  translateVectorPath,
  setVectorPathSegmentType } from './vector-path.js';
import { openVectorDocument, modifyVectorShape, modifyVectorShapes,
  matchingShapeIds, vectorPalette, undoVectorEdit, redoVectorEdit,
  resetVectorEdits, optimizeVectorDocument, hasVectorEdits, serializeVectorDocument } from './vector-editor.js';
import { mountExtras } from './extras.js';
import {mountStudio} from './studio.js';
import {scopeDesktop,queueArtworkSource} from './product-composition.js';
import './style.css';
const icons = {
  layers: '<rect x="4" y="4" width="11" height="11" rx="3"/><path d="M9 19h8a3 3 0 0 0 3-3V9"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1"/><path d="m3 16 6-5 4 4 3-3 5 5"/>',
  x: '<path d="m6 6 12 12M6 18 18 6"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.2 5.5M20 4v7h-7"/>',
  video: '<rect x="3" y="5" width="14" height="14" rx="3"/><path d="m17 10 4-3v10l-4-3"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;

document.querySelector('#app').innerHTML = `
<div class="titlebar"><button id="sidebar-toggle" type="button" aria-controls="app-sidebar" aria-expanded="true" aria-label="Collapse sidebar" title="Collapse sidebar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/></svg></button><img hidden draggable="false" data-brand-image alt=""><span>Chomp</span></div>
<div class="app-shell">
  <aside class="sidebar" id="app-sidebar">
    <div class="sidebar-brand brand"><img hidden draggable="false" data-brand-image class="brand-mark" alt=""><strong>Chomp</strong></div>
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
  <div id="updates-modal" class="updates-backdrop" hidden>
    <section class="updates-dialog" role="dialog" aria-modal="true" aria-labelledby="updates-heading">
      <header class="updates-dialog-header"><h2 id="updates-heading">Software update</h2></header>
      <div class="updates-dialog-body">
        <div class="updates-version" id="updates-version">Chomp 2.5.2</div>
        <p id="updates-message">Check for updates.</p>
        <div class="updates-progress" id="updates-progress-wrap" hidden><progress max="100" value="0" id="updates-progress"></progress><span id="updates-percent"></span></div>
        <p id="updates-warning" class="updates-warning" hidden></p><section id="updates-products" class="update-product-choice" hidden><h3>Choose your applications</h3><p>Chomp Convert is the only product offered through this updater. The paid editor is distributed separately. Your current installation and files are retained until a verified migration is supported.</p><div id="updates-product-list"></div><div class="update-product-actions"><button type="button" id="updates-product-download" class="button primary">Download selected</button><button type="button" id="updates-product-skip" class="button secondary">Skip this release</button></div><p id="updates-product-error" role="status"></p></section>
        <div class="updates-channel-panel" id="product-track-panel"><label for="product-track">Future product track</label><select id="product-track"><option value="follow">Ask me when 3.0 arrives</option><option value="legacy">Stay on Chomp 2.7.x</option><option value="converter">Upgrade to Chomp Convert</option></select><p>Choose whether to stay on the unified version or move to Chomp Convert. The paid Chomp editor will be distributed separately and is not included in this upgrade.</p></div><div id="updates-channel-panel" class="updates-channel-panel"><label for="updates-channel">Update channel</label><select id="updates-channel"><option value="stable">Stable (recommended)</option><option value="beta">Beta program</option></select><p id="updates-channel-hint">Get early access to preview releases. Beta builds may contain bugs. Leaving beta does not downgrade your installed version.</p></div>
      </div>
      <footer class="updates-actions"><button type="button" id="updates-check" class="button secondary">Check now</button><button type="button" id="updates-action" class="button primary" hidden>Download update</button></footer>
    </section>
  </div>
  <div id="updates-toast" class="updates-toast" role="status" hidden><span id="updates-toast-message">Update available</span><button id="updates-toast-open" type="button">View</button><button id="updates-toast-dismiss" type="button" aria-label="Dismiss update notice">×</button></div>
</div>`;

const $ = id => document.getElementById(id);
const desktop=window.desktop;
const api=scopeDesktop(desktop,['shared','media','metadata']);
const editorApi=scopeDesktop(desktop,['shared','editor']);
const settingsApi=scopeDesktop(desktop,['shared']);
let sidebarCollapsed=false,studioSidebarBefore=null;try{sidebarCollapsed=localStorage.getItem('chomp.sidebar.collapsed')==='true';}catch{}function setSidebarCollapsed(value,persist=studioSidebarBefore===null){sidebarCollapsed=value;document.documentElement.dataset.sidebar=value?'collapsed':'expanded';const button=$('sidebar-toggle');button.setAttribute('aria-expanded',String(!value));button.title=value?'Show application sidebar':'Hide application sidebar';button.setAttribute('aria-label',button.title);if(persist)try{localStorage.setItem('chomp.sidebar.collapsed',String(value));}catch{}}$('sidebar-toggle').onclick=()=>setSidebarCollapsed(!sidebarCollapsed);for(const b of document.querySelectorAll('.tool-nav button,.sidebar-updates button')){const label=b.querySelector('span')?.textContent||b.textContent;b.title=label;b.setAttribute('aria-label',label);}setSidebarCollapsed(sidebarCollapsed);function restoreStudioSidebar(){if(studioSidebarBefore!==null){const previous=studioSidebarBefore;studioSidebarBefore=null;setSidebarCollapsed(previous,false);}}
let brandRequest=0;async function applyBrand(platform){const request=++brandRequest;let src='./icon.png';if(platform==='darwin'){for(const img of document.querySelectorAll('[data-brand-image]')){img.hidden=true;img.removeAttribute('src');}src=await api?.getBrandIcon?.().catch(()=>null)||null;}if(request!==brandRequest)return;for(const img of document.querySelectorAll('[data-brand-image]')){img.draggable=false;if(src){img.src=src;img.hidden=false;img.onerror=()=>{img.hidden=true;img.removeAttribute('src');};}else{img.removeAttribute('src');img.hidden=true;}}const favicon=document.querySelector('link[rel=icon]');if(favicon){if(src)favicon.href=src;else favicon.removeAttribute('href');}}document.addEventListener('dragstart',event=>{if(event.target.closest?.('[data-brand-image],.sidebar-brand,.titlebar'))event.preventDefault();});
function applyAppearance(state) { document.documentElement.dataset.theme = state.dark ? 'dark' : 'light'; document.documentElement.dataset.platform = state.platform; document.documentElement.dataset.glass=state.platform==='darwin'&&state.glass==='native'?'native':'opaque'; applyBrand(state.platform); }
if (api) { api.getAppearance().then(applyAppearance).catch(error => notice(error.message)); api.onAppearance(applyAppearance); }
else { applyAppearance({ dark: matchMedia('(prefers-color-scheme: dark)').matches, platform: 'browser', preference: 'system' }); }
let pendingPdfs=[];
let activeRecipe=null;let items = [], folderRoots = [], output = null, running = false, stopped = false, worker = null, scanning = false;
// Folder actions only apply when every queued item came from a folder import.
const isFolderBatch = () => !!items.length && !!folderRoots.length && items.every(item => !!item.rootId);
const mode = () => isFolderBatch() ? document.querySelector('[name="folder-mode"]:checked').value : 'files';
const urls = new Set();
let workspaceMode='compress',selectedId=null,previewTimer=null,previewVersion=0,previewWorker=null,previewOriginalUrl=null,previewResultUrl=null;
let videoEngineReady=false, videoEngineVersion='', videoEngineCodecs={}, currentVideoProgress=null;
let previewZoom=1,previewX=0,previewY=0,previewPanMode=false,previewPointer=null;
let editorActive=false,editorPending=false,editorSelection=null,editorSvg=null;
let editorPointMode=false,editorPointSelection=null,editorPointDrag=null,inspectorPage=0;
let editorInsertMode=false,editorColorPick=false,backgroundColorPick=false;
let editorMoveMode=false,editorShapeDrag=null;
let sampleCanvas=null,sampleContext=null,sampleImageId=null;
const inspectorBoundsCache=new Map();
const INSPECTOR_PAGE_SIZE=48;
const SVG_NS='http://www.w3.org/2000/svg';
const correctionFields=["cameraMake","cameraModel","cameraLensMake","cameraLensModel","cameraFocalLength","cameraFocalLength35mm","cameraAperture","cameraExposure","cameraISO","cameraCaptured","cameraOffset"];
const metadataFields=['title','description','creator','copyright','keywords','rating',...correctionFields];
const captureLabels={make:'Manufacturer',model:'Camera model',lensMake:'Lens manufacturer',lensModel:'Lens model',focalLength:'Focal length (mm)',focalLength35mm:'35 mm equivalent',aperture:'Aperture (f/)',exposure:'Exposure (seconds)',iso:'ISO',captured:'Capture date',offsetTime:'Time zone',digitized:'Digitized date',modified:'Recorded modification date',software:'Software'};
function metadataEligible(item=selectedItem()){return !!item&&item.kind!=='video'&&['jpg','png','webp','avif','heic','heif'].includes(item.format);}
function renderMetadataEditor(item=selectedItem()){
 if(workspaceMode!=='metadata')return;
 const record=item?.cameraMetadata||{},ready=metadataEligible(item)&&!!item.metadataRead;
 const list=$('metadata-capture');list.replaceChildren();
 for(const [key,label] of Object.entries(captureLabels)){if(record[key]===undefined||record[key]==='')continue;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=String(record[key]);list.append(dt,dd);}
 if(!list.children.length){const dd=document.createElement('dd');dd.textContent=ready?'No recorded camera fields found.':metadataEligible(item)?'Wait for the image preview.':'Select a JPEG, PNG, WebP, AVIF or HEIC image.';list.append(dd);}
 if(ready&&!item.metadataDraft)item.metadataDraft={title:'',description:record.description||'',creator:record.creator||'',copyright:record.copyright||'',keywords:'',rating:''};
 for(const key of metadataFields){const el=$('meta-'+key);el.disabled=!ready||running;el.value=ready?(item.metadataDraft[key]||''):'';}
 $('metadata-clear-corrections').disabled=!ready||running;
 $('metadata-import').disabled=!ready||running||!api?.openMetadataSidecar;
 $('metadata-save-embedded').disabled=!ready||running||item.format!=='jpg'||!api?.saveMetadataEmbedded;
 $('metadata-iphone').disabled=!ready||running;$('metadata-lens').disabled=!ready||running;
 $('metadata-apply-model').disabled=!ready||running;
}
function updateMetadataControls(){
 const active=workspaceMode==='metadata';$('metadata-controls').hidden=!active;
 if(active)for(const id of ['image-format-controls','video-controls','trace-controls','background-section','compression-controls','advanced-settings','quick-panel','output-controls','replace-warning'])$(id).hidden=true;
}
const traceControls = () => normalizeTraceOptions({
  mode:$('trace-mode').value, colors:$('trace-colors').value,
  smoothing:$('trace-smoothing').value,corners:$('trace-corners').value,
  cleanup:$('trace-cleanup').value,resolution:$('trace-resolution').value
});
function renderZoom(){
  const transform='translate('+previewX+'px, '+previewY+'px) scale('+previewZoom+')';
  $('original-img').style.transform=transform;
  $('result-img').style.transform=transform;
  $('vector-source-overlay').style.transform=transform;
  if(editorSvg){
    editorSvg.style.transform=transform;
    const doc=currentVectorEditor();
    if(doc){
      const stage=$('preview-stage');
      const scale=Math.min(Math.max(1,stage.clientWidth-84)/Math.max(1,doc.boxWidth),
        Math.max(1,stage.clientHeight-76)/Math.max(1,doc.boxHeight))*previewZoom;
      editorSvg.querySelectorAll('.vector-point-handle').forEach(circle=>{
        const size=circle.classList.contains('anchor')?4.25:3.1;
        circle.setAttribute('r',String(Math.min(80,size/Math.max(.0001,scale))));
      });
    }
  }
  $('zoom-value').textContent=Math.round(previewZoom*100)+'%';
  const enabled=previewPanMode&&previewZoom>1;
  $('zoom-pan').disabled=previewZoom===1;
  $('zoom-pan').classList.toggle('selected',enabled);
  $('zoom-pan').setAttribute('aria-pressed',String(enabled));
  $('preview-stage').classList.toggle('pan-mode',enabled);
}
function setZoom(value){
  previewZoom=Math.max(1,Math.min(8,Math.round(value*4)/4));
  if(previewZoom===1){previewX=0;previewY=0;previewPanMode=false;}
  renderZoom();
}
function limitPan(){
  const stage=$('preview-stage');
  const maxX=stage.clientWidth*(previewZoom-1)/2;
  const maxY=stage.clientHeight*(previewZoom-1)/2;
  previewX=Math.max(-maxX,Math.min(maxX,previewX));
  previewY=Math.max(-maxY,Math.min(maxY,previewY));
}
const MIME={jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',avif:'image/avif',ico:'image/x-icon'};
const workspaceCopy={compress:['Compress','Compression'],convert:['Convert','Conversion'],vectorize:['Vectorize','Vectorization'],metadata:['Metadata','Metadata editor'],video:['Video','Video compression']};
const preferredFormats={compress:'webp',convert:'png',vectorize:'svg',metadata:'png',video:'webp'};
// The input formats are intentionally shared, including SVG. These lists only
// restrict OUTPUT choices, so SVG -> PNG/JPEG/WebP/AVIF remains possible in Convert.
const outputFormats={
  compress:['original','webp','jpg','png','avif','ico'],
  video:['original','webp','jpg','png','avif'],
  convert:['webp','jpg','png','avif','ico'],
  metadata:['png'],
  vectorize:['svg']
};
const optionLabels=new Map([...$('format').options].map(option=>[option.value,option.textContent]));
function availableFormats(){return activeRecipe&&workspaceMode==='compress'?[...outputFormats.compress,'svg']:outputFormats[workspaceMode];}
function syncOutputFormats(){
  const values=mode()==='replace'?['original']:availableFormats();
  const requested=mode()==='replace'?'original':preferredFormats[workspaceMode];
  $('format').replaceChildren(...values.map(value=>new Option(optionLabels.get(value),value)));
  $('format').value=values.includes(requested)?requested:values[0];
  $('format').disabled=mode()==='replace';
  $('format').onchange();
}
function selectedItem(){return items.find(item=>item.id===selectedId)||null;}
function eligibleItems(){
  if(activeRecipe&&workspaceMode!=='metadata')return items.filter(item=>matchesRecipe(item,activeRecipe));
  return items.filter(item => workspaceMode==='metadata' ? metadataEligible(item) : item.kind==='metadata' ? false : workspaceMode==='video' ? item.kind==='video' :
    workspaceMode==='compress' ? true : item.kind!=='video');
}
const VIDEO_COMPAT={
  mp4:['h264','hevc','av1'],mkv:['h264','hevc','av1','vp9'],
  mov:['h264','hevc'],webm:['vp9','av1'],gif:['gif']
};
function updateVideoChoices(){
  const available=new Set(Object.entries(videoEngineCodecs)
    .filter(([,v])=>Array.isArray(v)&&v.length).map(([k])=>k));
  const codec=$('video-codec');
  for(const option of codec.options)option.disabled=videoEngineReady&&!available.has(option.value);
  if(videoEngineReady&&!available.has(codec.value)){
    const preferred=['h264','hevc','av1','vp9','gif'].find(c=>available.has(c));
    if(preferred)codec.value=preferred;
  }
  const supported=Object.keys(VIDEO_COMPAT)
    .filter(format=>VIDEO_COMPAT[format].includes(codec.value));
  for(const option of $('video-format').options)option.disabled=!supported.includes(option.value);
  if(!supported.includes($('video-format').value))
    $('video-format').value=supported.includes('mp4')?'mp4':supported[0];
}
$('video-codec').onchange=updateVideoChoices;
function updateVideoControls(){
  const visible=workspaceMode==='video' ||
    (workspaceMode==='compress' && (activeRecipe?mediaRules(activeRecipe).videos:items.some(item=>item.kind==='video')));
  $('video-controls').hidden=!visible;
  $('image-format-controls').hidden=workspaceMode==='video'||workspaceMode==='metadata';

}
async function refreshVideoEngine(){
  if(!api?.getVideoEngine)return;
  try{
    const result=await api.getVideoEngine();
    videoEngineReady=!!result.available;
    videoEngineVersion=result.version||'';
    videoEngineCodecs=result.codecs||{};
    updateVideoChoices();updateVideoControls();buttonState();
  }catch(e){
    videoEngineReady=false;videoEngineVersion='';videoEngineCodecs={};
    notice('Video compression is unavailable.');buttonState();
  }
}
if(api?.onVideoProgress)api.onVideoProgress(({id,percent})=>{
  if(!currentVideoProgress || currentVideoProgress.id!==id || !running)return;
  const value=Math.max(0,Math.min(100,Number(percent)||0));
  const item=items.find(entry=>entry.id===id);
  if(item)updateItem(item,'Encoding '+Math.round(value)+'%','working');
  $('progress').value=(currentVideoProgress.processed+value/100)/currentVideoProgress.total*100;
  $('progress-text').textContent='Compressing video · '+Math.round(value)+'%';
});
function releasePreviewUrls(){
  if(previewOriginalUrl)URL.revokeObjectURL(previewOriginalUrl);
  if(previewResultUrl)URL.revokeObjectURL(previewResultUrl);
  previewOriginalUrl=previewResultUrl=null;
}
function stopPreview(){
  ++previewVersion;clearTimeout(previewTimer);
  if(previewWorker){previewWorker.terminate();previewWorker=null;}
}

async function sourceSha256(data){
  const digest=await crypto.subtle.digest('SHA-256',data);
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function vectorSignature(){
  return JSON.stringify({
    detail:$('trace-detail').value, options:traceControls(),
    removeBackground:$('remove-bg').checked, tolerance:$('bg-tolerance').value,
    area:document.querySelector('[name="bg-mode"]:checked').value,
    background:$('bg-color-source').value==='manual' ? $('bg-color').value : null,
    resize:$('resize').checked ? [$('max-size').value,currentResizeRecipe()] : null
  });
}
function currentVectorEditor(item=selectedItem()){
  if (!item || !item.vectorEditor || item.vectorEditor.signature!==vectorSignature()) return null;
  return item.vectorEditor.doc;
}
function closeVectorEditor(){
  editorActive=false;editorPending=false;editorSelection=null;
  editorPointMode=false;editorPointSelection=null;editorPointDrag=null;inspectorPage=0;
  editorMoveMode=false;editorShapeDrag=null;
  backgroundColorPick=false;$('preview-stage').classList.remove('source-color-picker');
  editorInsertMode=false;editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  sampleCanvas=null;sampleContext=null;sampleImageId=null;
  $('vector-source-overlay').hidden=true;
  $('vector-source-overlay').removeAttribute('src');
  $('vector-overlay-toggle').checked=false;
  $('vector-overlay-opacity').disabled=true;
  $('vector-overlay-opacity').value='30';
  $('vector-overlay-percent').textContent='30%';
  inspectorBoundsCache.clear();
  // Bulk actions are opt-in per editing session; never carry them to a new file.
  $('vector-match-colors').checked=false;
  $('vector-snap-toggle').checked=true;
  $('vector-only-small').checked=false;
  if(editorSvg){editorSvg.remove();editorSvg=null;}
  $('vector-edit-toolbar').hidden=true;
  $('vector-palette').hidden=true;
  $('vector-inspector').hidden=true;
  $('vector-point-help').hidden=true;
  $('vector-point-mode').setAttribute('aria-pressed','false');
  $('vector-move-mode').setAttribute('aria-pressed','false');
  $('preview-stage').classList.remove('editing-vector');
  $('preview-stage').classList.toggle('result-only', $('result-view').classList.contains('selected'));
  $('result-img').hidden=!previewResultUrl;
}
function renderVectorPalette() {
  const doc=currentVectorEditor();
  const target=$('vector-palette-swatches');
  target.replaceChildren();
  if(!doc || !editorActive)return;
  const selectedFill=doc.shapes.find(shape=>shape.id===editorSelection)?.fill;
  for(const {fill,count,shapeId} of vectorPalette(doc)){
    const button=document.createElement('button');
    button.type='button';button.className='vector-palette-swatch';
    button.title=fill+' · '+count+' shape'+(count===1?'':'s');
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(selectedFill===fill));
    button.classList.toggle('active',selectedFill===fill);
    const swatch=document.createElement('span');
    swatch.className='vector-swatch-dot';
    swatch.style.backgroundColor=fill;
    const label=document.createElement('span');
    label.textContent=fill;
    const number=document.createElement('small');
    number.textContent=String(count);
    button.append(swatch,label,number);
    button.onclick=()=>selectEditorShape(shapeId);
    target.append(button);
  }
}
function editorToolbar(){
  const doc=currentVectorEditor();
  const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
  const visible=doc?.shapes.filter(s=>!s.hidden)||[];
  const position=shape ? visible.indexOf(shape)+1 : 0;
  $('vector-edit-label').textContent=shape ? 'Shape '+position+' of '+visible.length
    : visible.length ? 'Select a shape · '+visible.length+' available' : 'No visible shapes';
  $('vector-shape-color').disabled=!shape;
  $('vector-shape-hex').disabled=!shape;
  if(shape){
    $('vector-shape-color').value=shape.fill;
    $('vector-shape-hex').value=shape.fill;
  }
  $('vector-delete-shape').disabled=!shape;
  $('vector-undo').disabled=!doc?.undoStack.length;
  $('vector-redo').disabled=!doc?.redoStack.length;
  $('vector-reset').disabled=!doc || !hasVectorEdits(doc);
  $('vector-match-colors').disabled=!shape;
  $('vector-move-mode').disabled=!shape;
  $('vector-snap-toggle').disabled=!shape || !editorMoveMode;
  $('vector-move-mode').classList.toggle('selected',editorMoveMode);
  $('vector-move-mode').setAttribute('aria-pressed',String(editorMoveMode));
  $('vector-point-mode').disabled=!shape;
  $('vector-point-mode').classList.toggle('selected',editorPointMode);
  $('vector-point-mode').setAttribute('aria-pressed',String(editorPointMode));
  $('vector-point-help').hidden=!editorPointMode;
  $('vector-add-point').disabled=!shape||!editorPointMode;
  $('vector-add-point').classList.toggle('selected',editorInsertMode);
  $('vector-add-point').setAttribute('aria-pressed',String(editorInsertMode));
  $('vector-remove-point').disabled=!shape||!editorPointMode||!editorPointSelection||
    editorPointSelection.role!=='anchor'||editorPointSelection.index===0;
  const segmentSelected=!!shape&&editorPointMode&&editorPointSelection?.role==='anchor'&&
    editorPointSelection.index>0;
  $('vector-straight').disabled=!segmentSelected;
  $('vector-curve').disabled=!segmentSelected;
  $('vector-optimize').disabled=!doc||!doc.shapes.some(s=>!s.hidden);
  $('vector-eyedropper').disabled=!shape;
  $('vector-eyedropper').classList.toggle('selected',editorColorPick);
  $('vector-eyedropper').setAttribute('aria-pressed',String(editorColorPick));
}

function shapeInspectorBounds(shape) {
  const cached=inspectorBoundsCache.get(shape.id);
  if(cached?.d===shape.d)return cached.bounds;
  let bounds;
  try{bounds=vectorPathBounds(shape.d);}
  catch{
    const doc=currentVectorEditor();
    bounds={x:0,y:0,width:doc?.boxWidth||0,height:doc?.boxHeight||0};
  }
  inspectorBoundsCache.set(shape.id,{d:shape.d,bounds});
  return bounds;
}
function inspectorShapes(){
  const doc=currentVectorEditor();
  if(!doc)return [];
  const small=$('vector-only-small').checked;
  // Relative thresholds keep tiny glyphs discoverable even in large wordmarks.
  const threshold=Math.max(4,Math.max(doc.boxWidth,doc.boxHeight)*.075);
  return doc.shapes.filter(shape=>{
    if(shape.hidden)return false;
    if(!small)return true;
    const b=shapeInspectorBounds(shape);
    return Math.max(b.width,b.height)<=threshold;
  });
}
function selectEditorShape(id,focus=false){
  const doc=currentVectorEditor();
  if(!doc || (id && !doc.shapes.some(s=>s.id===id&&!s.hidden)))return;
  if(editorSelection!==id)editorPointSelection=null;
  editorSelection=id;
  const entries=inspectorShapes();
  const index=entries.findIndex(shape=>shape.id===id);
  if(index>=0)inspectorPage=Math.floor(index/INSPECTOR_PAGE_SIZE);
  renderShapeOverlay();
  if(focus)focusEditorShape();
}
function nextEditorShape(direction){
  const entries=inspectorShapes();
  if(!entries.length)return;
  const i=entries.findIndex(shape=>shape.id===editorSelection);
  const next=i<0?(direction>0?0:entries.length-1):(i+direction+entries.length)%entries.length;
  selectEditorShape(entries[next].id,true);
}
function focusEditorShape(){
  if(!editorSvg || !editorSelection)return;
  const path=editorSvg.querySelector('path[data-chomp-shape="'+editorSelection+'"]');
  if(!path)return;
  setZoom(1);
  const bounds=path.getBBox();
  const matrix=editorSvg.getScreenCTM();
  const stage=$('preview-stage').getBoundingClientRect();
  if(!matrix || !stage.width || !stage.height)return;
  const pixelScale=Math.hypot(matrix.a,matrix.b);
  if(!pixelScale)return;
  const zoom=Math.max(1.5,Math.min(8,.65*Math.min(
    stage.width/(Math.max(1,bounds.width)*pixelScale),
    stage.height/(Math.max(1,bounds.height)*pixelScale)
  )));
  const midpoint=editorSvg.createSVGPoint();
  midpoint.x=bounds.x+bounds.width/2;
  midpoint.y=bounds.y+bounds.height/2;
  const center=midpoint.matrixTransform(matrix);
  setZoom(zoom);
  previewX=(stage.left+stage.width/2-center.x)*previewZoom;
  previewY=(stage.top+stage.height/2-center.y)*previewZoom;
  limitPan();renderZoom();
}
function renderShapeInspector(){
  const target=$('vector-inspector-list');
  target.replaceChildren();
  if(!editorActive)return;
  const entries=inspectorShapes();
  const pageCount=Math.max(1,Math.ceil(entries.length/INSPECTOR_PAGE_SIZE));
  inspectorPage=Math.max(0,Math.min(inspectorPage,pageCount-1));
  $('vector-inspector-count').textContent=entries.length+' shapes';
  $('vector-inspector-page').textContent=(inspectorPage+1)+' / '+pageCount;
  $('vector-inspector-back').disabled=inspectorPage===0;
  $('vector-inspector-forward').disabled=inspectorPage===pageCount-1;
  $('vector-shape-prev').disabled=!entries.length;
  $('vector-shape-next').disabled=!entries.length;
  $('vector-shape-focus').disabled=!editorSelection;
  const from=inspectorPage*INSPECTOR_PAGE_SIZE;
  for(let i=from;i<Math.min(entries.length,from+INSPECTOR_PAGE_SIZE);i++){
    const shape=entries[i];
    const bounds=shapeInspectorBounds(shape);
    const item=document.createElement('button');
    item.type='button';
    item.className='vector-inspector-item';
    item.setAttribute('role','option');
    item.setAttribute('aria-selected',String(shape.id===editorSelection));
    item.classList.toggle('selected',shape.id===editorSelection);
    const swatch=document.createElement('span');
    swatch.className='vector-swatch-dot';
    swatch.style.backgroundColor=shape.fill;
    const name=document.createElement('strong');
    name.textContent='Shape '+(Number(shape.id.slice(1))+1);
    const dimensions=document.createElement('small');
    dimensions.textContent=Math.round(bounds.width)+' × '+Math.round(bounds.height);
    item.append(swatch,name,dimensions);
    item.title='Select and zoom to shape '+(Number(shape.id.slice(1))+1);
    item.onclick=()=>selectEditorShape(shape.id,true);
    target.append(item);
  }
}


function updateSourceOverlay(){
  const visible=editorActive && $('vector-overlay-toggle').checked && !!previewOriginalUrl;
  const img=$('vector-source-overlay');
  if(visible && img.src!==previewOriginalUrl)img.src=previewOriginalUrl;
  img.hidden=!visible;
  img.style.opacity=String(Number($('vector-overlay-opacity').value)/100);
  $('vector-overlay-opacity').disabled=!editorActive || !$('vector-overlay-toggle').checked;
  $('vector-overlay-percent').textContent=$('vector-overlay-opacity').value+'%';
}
function getLocalPoint(svg,clientX,clientY){
  const matrix=svg.getScreenCTM();
  if(!matrix)throw new Error('Preview coordinates unavailable.');
  const p=svg.createSVGPoint();
  p.x=clientX;p.y=clientY;
  return p.matrixTransform(matrix.inverse());
}
async function ensureSourceCanvas(){
  const item=selectedItem(),image=$('original-img');
  if(!item || !image.src)throw new Error('Choose an image before sampling colors.');
  if(sampleContext && sampleImageId===item.id)return {canvas:sampleCanvas,ctx:sampleContext};
  if(!image.complete || !image.naturalWidth)await image.decode();
  const factor=Math.min(1,Math.sqrt(3_000_000/(image.naturalWidth*image.naturalHeight)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*factor));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*factor));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw new Error('Unable to sample source image colors.');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  sampleCanvas=canvas;sampleContext=ctx;sampleImageId=item.id;
  return {canvas,ctx};
}
async function sampleSourcePixel(fractionX,fractionY){
  const {canvas,ctx}=await ensureSourceCanvas();
  if(!Number.isFinite(fractionX)||!Number.isFinite(fractionY)||
     fractionX<0||fractionY<0||fractionX>=1||fractionY>=1)
    throw new Error('Click within the source image to sample a color.');
  const x=Math.max(0,Math.min(canvas.width-1,Math.floor(fractionX*canvas.width)));
  const y=Math.max(0,Math.min(canvas.height-1,Math.floor(fractionY*canvas.height)));
  const [r,g,b,a]=ctx.getImageData(x,y,1,1).data;
  if(a<8)throw new Error('That source pixel is transparent.');
  return '#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function stageImageFractions(x,y){
  // The original preview uses object-fit: contain with fixed inner padding.
  const img=$('original-img');
  const rect=img.getBoundingClientRect();
  const style=getComputedStyle(img);
  const pl=parseFloat(style.paddingLeft)||0,pr=parseFloat(style.paddingRight)||0;
  const pt=parseFloat(style.paddingTop)||0,pb=parseFloat(style.paddingBottom)||0;
  const width=Math.max(1,rect.width-pl-pr),height=Math.max(1,rect.height-pt-pb);
  const naturalW=img.naturalWidth,naturalH=img.naturalHeight;
  if(!naturalW || !naturalH)throw new Error('Original preview is still rendering.');
  const factor=Math.min(width/naturalW,height/naturalH);
  const scaledW=naturalW*factor,scaledH=naturalH*factor;
  const left=rect.left+pl+(width-scaledW)/2;
  const top=rect.top+pt+(height-scaledH)/2;
  return [(x-left)/scaledW,(y-top)/scaledH];
}
async function sampleEditorColor(event,svg){
  const doc=currentVectorEditor();
  if(!doc)return;
  const local=getLocalPoint(svg,event.clientX,event.clientY);
  const fractionX=local.x/doc.boxWidth,fractionY=local.y/doc.boxHeight;
  const color=await sampleSourcePixel(fractionX,fractionY);
  editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  applySelectedFill(color);
  editorToolbar();
  notice('Sampled '+color+' from the original image.');
}
function refreshPointButtons(){
  const node=editorPointSelection;
  const doc=currentVectorEditor();
  const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
  const anchor=!!shape && editorPointMode && node?.role==='anchor';
  $('vector-remove-point').disabled=!anchor || node.index===0;
  $('vector-straight').disabled=!anchor || node.index===0;
  $('vector-curve').disabled=!anchor || node.index===0;
}

function renderSelectedPathPoints(svg,shape){
  if(!editorPointMode || !shape)return;
  let points;
  try{points=vectorPathPoints(shape.d,480);}
  catch{points={nodes:[],tooMany:true};}
  const group=document.createElementNS(SVG_NS,'g');
  group.classList.add('vector-points');
  if(points.tooMany){
    $('vector-point-help').textContent='This path has too many points to display. Try less detail or higher cleanup.';
    svg.append(group);return;
  }
  $('vector-point-help').textContent='Drag anchors or Bézier handles to reshape this path. Arrow keys nudge the selected point.';
  const doc=currentVectorEditor();
  const stage=$('preview-stage');
  const scale=Math.min(Math.max(1,stage.clientWidth-84)/Math.max(1,doc.boxWidth),
    Math.max(1,stage.clientHeight-76)/Math.max(1,doc.boxHeight))*previewZoom;
  const guides=document.createElementNS(SVG_NS,'g');
  guides.classList.add('vector-point-guides');
  const nodes=points.nodes;
  for(let i=0;i<nodes.length;i++){
    const node=nodes[i];
    if(node.role==='anchor')continue;
    const target=node.role==='control1'
      ? [...nodes.slice(0,i)].reverse().find(candidate=>candidate.role==='anchor')
      : nodes.slice(i+1).find(candidate=>candidate.role==='anchor');
    if(!target)continue;
    const guide=document.createElementNS(SVG_NS,'line');
    guide.setAttribute('x1',target.x);guide.setAttribute('y1',target.y);
    guide.setAttribute('x2',node.x);guide.setAttribute('y2',node.y);
    guides.append(guide);
  }
  group.append(guides);
  for(const node of points.nodes){
    const circle=document.createElementNS(SVG_NS,'circle');
    circle.classList.add('vector-point-handle',node.role==='anchor'?'anchor':'control');
    circle.setAttribute('cx',node.x);circle.setAttribute('cy',node.y);
    circle.setAttribute('r',String(Math.min(80,(node.role==='anchor'?4.25:3.1)/Math.max(.0001,scale))));
    circle.setAttribute('data-node-index',String(node.index));
    circle.setAttribute('data-node-role',node.role);
    circle.setAttribute('aria-label',node.role+' '+node.index);
    if(editorPointSelection && node.index===editorPointSelection.index &&
       node.role===editorPointSelection.role)circle.classList.add('active');
    circle.addEventListener('pointerdown',event=>{
      if(event.button!==0)return;
      event.stopPropagation();event.preventDefault();
      editorPointSelection={index:node.index,role:node.role};
      refreshPointButtons();
      editorPointDrag={
        pointerId:event.pointerId,shapeId:shape.id,original:shape.d,
        current:shape.d,index:node.index,role:node.role,circle,
        path:svg.querySelector('path[data-chomp-shape="'+shape.id+'"]')
      };
      svg.setPointerCapture(event.pointerId);
      circle.classList.add('active');
    });
    group.append(circle);
  }
  svg.append(group);
}

function updateVectorPointDrag(event){
  const drag=editorPointDrag,svg=editorSvg;
  if(!drag||drag.pointerId!==event.pointerId||!svg)return;
  try{
    const point=getLocalPoint(svg,event.clientX,event.clientY);
    const d=moveVectorPathPoint(drag.original,drag.index,drag.role,point.x,point.y);
    drag.current=d;drag.path?.setAttribute('d',d);
    drag.circle?.setAttribute('cx',String(point.x));
    drag.circle?.setAttribute('cy',String(point.y));
  }catch{ /* Invalid out-of-bounds positions are ignored. */ }
  event.preventDefault();
}
function finishVectorPointDrag(event,commit=true){
  const drag=editorPointDrag;
  if(!drag||drag.pointerId!==event.pointerId)return;
  editorPointDrag=null;
  const doc=currentVectorEditor();
  if(commit && doc && drag.current!==drag.original &&
      modifyVectorShape(doc,drag.shapeId,{d:drag.current})){
    afterShapeEdit();
  }else renderShapeOverlay();
  event.preventDefault();
}
window.addEventListener('pointermove',updateVectorPointDrag,true);
window.addEventListener('pointerup',event=>finishVectorPointDrag(event,true),true);
window.addEventListener('pointercancel',event=>finishVectorPointDrag(event,false),true);
function updateVectorShapeDrag(event){
  const drag=editorShapeDrag;
  if(!drag || event.pointerId!==drag.pointerId)return;
  const point=getLocalPoint(drag.svg,event.clientX,event.clientY);
  let dx=point.x-drag.start.x,dy=point.y-drag.start.y;
  let guides=[];
  if($('vector-snap-toggle').checked && !event.altKey) {
    const matrix=drag.svg.getScreenCTM();
    const scale=matrix ? Math.hypot(matrix.a,matrix.b) : 1;
    const snap=snapShapeTranslation(drag.bounds,drag.others,drag.document,dx,dy,
      Math.min(20,8/Math.max(.0001,scale)));
    dx=snap.dx;dy=snap.dy;guides=snap.guides;
  }
  const lines=drag.svg.querySelector('.vector-snap-guides');
  if(lines){
    lines.replaceChildren();
    for(const guide of guides){
      const line=document.createElementNS(SVG_NS,'line');
      if(guide.axis==='x'){
        line.setAttribute('x1',guide.position);line.setAttribute('x2',guide.position);
        line.setAttribute('y1','0');line.setAttribute('y2',drag.document.height);
      }else{
        line.setAttribute('y1',guide.position);line.setAttribute('y2',guide.position);
        line.setAttribute('x1','0');line.setAttribute('x2',drag.document.width);
      }
      lines.append(line);
    }
  }
  // Avoid invalid SVG path coordinates while moving very large artwork.
  if(drag.bounds.x+dx < -32768 || drag.bounds.x+drag.bounds.width+dx > 32768 ||
     drag.bounds.y+dy < -32768 || drag.bounds.y+drag.bounds.height+dy > 32768)return;
  drag.dx=dx;drag.dy=dy;
  drag.path.setAttribute('transform','translate('+dx+' '+dy+')');
  event.preventDefault();
}
function finishVectorShapeDrag(event,commit=true){
  const drag=editorShapeDrag;
  if(!drag || event.pointerId!==drag.pointerId)return;
  editorShapeDrag=null;
  drag.svg.classList.remove('dragging-vector');
  if(commit && (Math.abs(drag.dx)>.005 || Math.abs(drag.dy)>.005)){
    try{
      const d=translateVectorPath(drag.original,drag.dx,drag.dy);
      const doc=currentVectorEditor();
      if(doc && modifyVectorShape(doc,drag.shapeId,{d})){
        afterShapeEdit();event.preventDefault();return;
      }
    }catch(error){notice(error.message);}
  }
  renderShapeOverlay();
  event.preventDefault();
}
window.addEventListener('pointermove',updateVectorShapeDrag,true);
window.addEventListener('pointerup',event=>finishVectorShapeDrag(event,true),true);
window.addEventListener('pointercancel',event=>finishVectorShapeDrag(event,false),true);
function renderShapeOverlay(){
  if(editorSvg){editorSvg.remove();editorSvg=null;}
  if(!editorActive)return;
  const doc=currentVectorEditor();
  if(!doc)return;
  const svg=document.createElementNS(SVG_NS,'svg');
  svg.classList.add('vector-edit-svg');
  svg.classList.toggle('moving-vector',editorMoveMode);
  svg.setAttribute('viewBox','0 0 '+doc.boxWidth+' '+doc.boxHeight);
  svg.setAttribute('preserveAspectRatio','xMidYMid meet');
  svg.setAttribute('aria-label','Select a vector shape to change its color or remove it');
  for(const shape of doc.shapes){
    if(shape.hidden)continue;
    const path=document.createElementNS(SVG_NS,'path');
    path.setAttribute('d',shape.d);
    path.setAttribute('fill',shape.fill);
    path.setAttribute('fill-rule','evenodd');
    if(shape.opacity!==null)path.setAttribute('fill-opacity',String(shape.opacity));
    path.setAttribute('data-chomp-shape',shape.id);
    if(shape.id===editorSelection)path.classList.add('selected-vector-shape');
    svg.append(path);
  }
  const chosen=doc.shapes.find(shape=>shape.id===editorSelection && !shape.hidden);
  if(editorMoveMode && chosen) {
    svg.addEventListener('pointerdown',event=>{
      if(event.button!==0 || editorPointMode || editorInsertMode || editorColorPick ||
         (previewPanMode && previewZoom>1))return;
      // Empty preview space is a valid drag handle for very small shapes.
      // Clicking a different painted shape still selects that shape normally.
      const hit=event.target.closest('path[data-chomp-shape]');
      if(hit && hit.getAttribute('data-chomp-shape')!==editorSelection)return;
      const path=svg.querySelector('path.selected-vector-shape');
      if(!path)return;
      const start=getLocalPoint(svg,event.clientX,event.clientY);
      editorShapeDrag={pointerId:event.pointerId,shapeId:chosen.id,
        original:chosen.d,dx:0,dy:0,start,path,svg,
        bounds:vectorPathBounds(chosen.d),
        document:{width:doc.boxWidth,height:doc.boxHeight},
        others:doc.shapes.filter(shape=>!shape.hidden && shape.id!==chosen.id)
          .map(shape=>shapeInspectorBounds(shape))};
      svg.setPointerCapture(event.pointerId);
      svg.classList.add('dragging-vector');
      event.preventDefault();
    });
  }
  if(editorMoveMode){
    const guides=document.createElementNS(SVG_NS,'g');
    guides.classList.add('vector-snap-guides');svg.append(guides);
  }
  renderSelectedPathPoints(svg,chosen);
  svg.addEventListener('click',event=>{
    if(previewPanMode && previewZoom>1)return;
    if(event.target.closest('circle[data-node-index]'))return;
    if(editorColorPick){
      sampleEditorColor(event,svg).catch(e=>notice(e.message));
      return;
    }
    const path=event.target.closest('path[data-chomp-shape]');
    if(editorInsertMode){
      if(path && path.getAttribute('data-chomp-shape')!==editorSelection){
        notice('Select that shape first, then insert a point on its outline.');
        return;
      }
      // Permit clicks just outside a thin stroke: the nearest segment is
      // still checked against a small screen-pixel distance below.
      try{
        const local=getLocalPoint(svg,event.clientX,event.clientY);
        const selected=currentVectorEditor()?.shapes.find(s=>s.id===editorSelection);
        const nearest=nearestVectorPathSegment(selected.d,local.x,local.y);
        const matrix=svg.getScreenCTM();
        const screenDistance=nearest?.distance * (matrix?Math.hypot(matrix.a,matrix.b):1);
        if(!nearest || screenDistance>14)
          throw new Error('Click closer to the selected path outline.');
        const d=insertVectorPathPoint(selected.d,nearest.index,nearest.t);
        if(modifyVectorShape(currentVectorEditor(),selected.id,{d})){
          editorPointSelection={index:nearest.index,role:'anchor'};
          editorInsertMode=false;
          afterShapeEdit();
        }
      }catch(e){notice(e.message);}
      return;
    }
    if((editorPointMode || editorMoveMode) && event.target===svg)return;
    selectEditorShape(path?.getAttribute('data-chomp-shape')||null);
  });
  editorSvg=svg;
  $('result-layer').append(svg);
  $('result-img').hidden=true;
  renderZoom();editorToolbar();renderVectorPalette();renderShapeInspector();
  updateSourceOverlay();
}
function editedSvgBytes(doc){
  return new TextEncoder().encode(serializeVectorDocument(doc));
}
function refreshEditedPreview(){
  const doc=currentVectorEditor();
  if(!doc)return;
  const data=editedSvgBytes(doc);
  if(previewResultUrl)URL.revokeObjectURL(previewResultUrl);
  previewResultUrl=URL.createObjectURL(new Blob([data],{type:'image/svg+xml'}));
  $('result-img').src=previewResultUrl;
  $('result-img').hidden=editorActive;
  $('metric-output').textContent=bytes(data.byteLength);
  const item=selectedItem();
  const percent=Math.round((1-data.byteLength/item.size)*100);
  $('metric-savings').textContent=percent>=0 ? percent+'% smaller' : Math.abs(percent)+'% larger';
  $('preview-status').textContent=hasVectorEdits(doc) ? 'Edited · ready' : 'Editable preview ready';
  if(editorActive)renderShapeOverlay();
}
function openShapeEditor(){
  const item=selectedItem();
  if(!item || running || scanning || editorPending || workspaceMode!=='vectorize' ||
     $('format').value!=='svg' || (item.format==='svg' && !item.canEditSvg) ||
     item.size>32*1024*1024)return;
  if(!currentVectorEditor(item)){
    editorPending=true;buttonState();queuePreview();return;
  }
  editorActive=true;editorPending=false;editorSelection=null;
  $('preview-stage').classList.add('editing-vector');
  $('preview-stage').classList.add('result-only');
  $('vector-edit-toolbar').hidden=false;
  $('vector-palette').hidden=false;
  $('vector-inspector').hidden=false;
  updateSourceOverlay();
  refreshEditedPreview();
  buttonState();
}
function afterShapeEdit(){
  const doc=currentVectorEditor();
  if(editorSelection && doc?.shapes.find(s=>s.id===editorSelection)?.hidden){
    editorSelection=null;editorPointMode=false;editorPointSelection=null;
    editorMoveMode=false;editorShapeDrag=null;
  }
  inspectorBoundsCache.clear();
  refreshEditedPreview();
}

function updateProvenanceBanner(item=selectedItem()){
  const result=item?.metadataInspection;
  const visible=!!result && item.kind!=='video' && item.format!=='svg' && workspaceMode!=='video' && (result.kinds.length>0||result.possibleProvenance);
  $('provenance-banner').hidden=!visible;
  if(!visible)return;
  $('provenance-label').textContent=result.possibleProvenance?'Possible provenance data found':'Metadata found';
  const parts=[...result.kinds];
  if(result.possibleProvenance)parts.push('Possible content credentials (not verified)');
  $('provenance-detail').textContent=parts.join(' · ')+(result.complete?'':' · Partial scan')+' — raster exports generally omit source metadata.';
}
function selectItem(item){
  closeVectorEditor();
  selectedId=item?.id??null;
  updateProvenanceBanner(item);renderMetadataEditor(item);
  previewPanMode=false;previewPointer=null;setZoom(1);
  document.querySelectorAll('.image-row').forEach(el=>el.classList.toggle('selected',el.dataset.id===String(selectedId)));
  $('selected-name').textContent=item?(item.relative||item.name):'No media selected';
  $('metric-original').textContent=item?bytes(item.size):'—';
  $('metric-output').textContent='—';$('metric-savings').textContent='—';
  $('stage-caption').textContent=item?item.name+' · '+item.format.toUpperCase():'Select an image to see its preview';
  $('preview-stage').classList.toggle('is-empty',!item);
  $('preview-stage').classList.toggle('video-selected',item?.kind==='video');
  $('original-img').hidden=true;$('result-img').hidden=true;
  $('video-preview').hidden=!item || item.kind!=='video';
  releasePreviewUrls();stopPreview();buttonState();
  if(item)queuePreview();
}
function queuePreview(){
  if(!selectedItem()||!api||running||scanning)return;
  const item=selectedItem();
  if(item.kind==='video'){
    stopPreview();releasePreviewUrls();
    $('original-img').hidden=true;$('result-img').hidden=true;
    $('video-preview').hidden=false;
    $('video-preview-name').textContent=item.name;
    $('video-preview-info').textContent=item.format.toUpperCase()+' · '+bytes(item.size);
    $('preview-status').textContent='Ready';
    $('preview-badge').textContent='VIDEO · '+item.format.toUpperCase();
    $('stage-caption').textContent='Video · '+bytes(item.size);;
    $('metric-output').textContent=item.outputSize ? bytes(item.outputSize) : '—';
    $('metric-savings').textContent=item.outputSize ?
      Math.round(100*(1-item.outputSize/item.size))+'%' : '—';
    return;
  }
  $('video-preview').hidden=true;
  if(item.vectorEditor && item.vectorEditor.signature!==vectorSignature()){
    delete item.vectorEditor;
    closeVectorEditor();
    notice('Tracing settings changed. Previous shape edits were cleared.');
  }
  sampleContext=null;sampleCanvas=null;sampleImageId=null;
  stopPreview();$('preview-status').textContent='Rendering…';
  $('metric-output').textContent='—';$('metric-savings').textContent='—';
  previewTimer=setTimeout(renderPreview,350);
}
async function renderPreview(){
  const item=selectedItem(),token=++previewVersion;
  if(!item||!api||running)return;
  if(item.kind==='metadata'&&workspaceMode!=='metadata'){$('original-img').hidden=true;$('result-img').hidden=true;$('preview-status').textContent='Open the Metadata workspace for this HEIC/HEIF file.';return;}
  const limit=workspaceMode==='metadata'?64*1024*1024:32*1024*1024;
  if(item.size>limit){$('preview-status').textContent=workspaceMode==='metadata'?'Metadata inspection limit: 64 MB':'Large image · export supported';return;}
  try{
    const data=await api.readImage(item.id);
    if(token!==previewVersion||selectedId!==item.id||running)return;
    item.metadataInspection=inspectMetadata(data);if(metadataEligible(item)){item.cameraMetadata=readCameraMetadata(data);item.metadataRead=true;}updateProvenanceBanner(item);renderMetadataEditor(item);
    releasePreviewUrls();
    if(item.kind==='metadata'){$('original-img').hidden=true;$('result-img').hidden=true;$('preview-status').textContent='Metadata loaded · HEIC preview unavailable';$('preview-badge').textContent=item.format.toUpperCase()+' · Original';$('stage-caption').textContent='Original file unchanged · metadata only';buttonState();return;}
    previewOriginalUrl=URL.createObjectURL(new Blob([data],{type:MIME[item.format]||'application/octet-stream'}));
    $('original-img').src=previewOriginalUrl;$('original-img').hidden=false;
    if(workspaceMode==='metadata'){$('result-img').src=previewOriginalUrl;$('result-img').hidden=false;$('preview-status').textContent=metadataEligible(item)?'Metadata loaded':'Format not supported';$('preview-badge').textContent=item.format.toUpperCase()+' · Original';$('stage-caption').textContent='Original image · no pixel changes';buttonState();return;}
    const target=$('format').value==='original'?item.format:$('format').value;
    const signature=vectorSignature();
    let tracingForEditor=target==='svg' &&
      (editorPending || !!currentVectorEditor(item));
    let imageHash=null;
    if(tracingForEditor || (target==='svg' && item.format==='svg')){
      imageHash=await sourceSha256(data);
      if(token!==previewVersion)return;
      if(item.vectorEditor && item.vectorEditor.sourceHash!==imageHash){
        delete item.vectorEditor;item.canEditSvg=false;closeVectorEditor();
        tracingForEditor=false;
        notice('Source image changed. Shape edits were cleared.');
      }
    }
    if(target==='jpg'&&$('remove-bg').checked){$('preview-status').textContent='JPEG cannot keep transparency';return;}
    const bitmap=item.format==='svg'?await decodeSvgBitmap(data):item.format==='ico'?await decodeIco(data):null;
    if(['eps','ai'].includes(item.documentSource)&&bitmap){const c=document.createElement('canvas');c.width=Math.min(512,bitmap.width);c.height=Math.min(512,bitmap.height);const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,c.width,c.height);const px=ctx.getImageData(0,0,c.width,c.height).data;if(!px.some((v,i)=>i%4===3&&v>0)){bitmap.close();throw Error('Imported vector artwork has no visible pixels; conversion did not succeed.');}}
    if(token!==previewVersion||running){bitmap?.close();return;}
    const local=new Worker(new URL('./codec.worker.js',import.meta.url),{type:'module'});
    previewWorker=local;
    local.onmessage=({data:result})=>{
      if(token!==previewVersion)return;
      previewWorker=null;local.terminate();
      if(result.error){
        editorPending=false;
        $('preview-status').textContent=result.error;buttonState();return;
      }
      // Chomp-generated SVGs can be opened again for shape editing. Other SVGs
      // remain valid passthrough inputs, without exposing unsupported tools.
      if(item.format==='svg' && target==='svg' && !currentVectorEditor(item)){
        try{
          item.vectorEditor={
            signature, sourceHash:imageHash,
            doc:openVectorDocument(new TextDecoder().decode(result.bytes))
          };
          item.canEditSvg=true;
        }catch{
          item.canEditSvg=false;
        }
      }else if(editorPending && tracingForEditor){
        try {
          item.vectorEditor={
            signature, sourceHash:imageHash,
            doc:openVectorDocument(new TextDecoder().decode(result.bytes))
          };
        }catch(error){
          editorPending=false;
          $('preview-status').textContent=error.message;
          buttonState();return;
        }
      }
      previewResultUrl=URL.createObjectURL(new Blob([result.bytes],{type:MIME[target]}));
      $('result-img').src=previewResultUrl;$('result-img').hidden=false;
      $('metric-output').textContent=bytes(result.bytes.byteLength);
      const percent=Math.round((1-result.bytes.byteLength/item.size)*100);
      $('metric-savings').textContent=percent>=0?percent+'% smaller':Math.abs(percent)+'% larger';
      $('preview-status').textContent='Preview ready';
      $('stage-caption').textContent=item.format.toUpperCase()+' · '+result.width+' × '+result.height;
      if(editorPending && currentVectorEditor(item)){
        editorPending=false;
        openShapeEditor();
      }else if(currentVectorEditor(item)){
        refreshEditedPreview();
      }
      buttonState();
      if(result.thumbnail&&!item.url){
        const url=URL.createObjectURL(new Blob([result.thumbnail],{type:'image/webp'}));
        urls.add(url);item.url=url;
        const img=document.createElement('img');img.src=url;img.alt='';
        item.el.querySelector('.thumbnail').replaceChildren(img);
      }
    };
    local.onerror=()=>{
      if(token!==previewVersion)return;
      editorPending=false;
      previewWorker=null;local.terminate();$('preview-status').textContent='Preview unavailable';
      buttonState();
    };
    const payload={
      bytes:data,bitmap,format:target,sourceFormat:item.format,
      quality:Number($('quality').value),maxSize:$('resize').checked?Number($('max-size').value):null,resizeRecipe:currentResizeRecipe(),
      maxBytes:$('limit-size').checked?Math.floor(Number($('max-bytes').value)*Number($('size-unit').value)):null,
      traceDetail:$('trace-detail').value,traceOptions:traceControls(),traceEditable:tracingForEditor,removeBackground:$('remove-bg').checked,
      bgTolerance:Number($('bg-tolerance').value),bgMode:document.querySelector('[name="bg-mode"]:checked').value,
      bgColor:$('bg-color-source').value==='manual'?$('bg-color').value:null
    };
    local.postMessage(payload,bitmap?[data.buffer,bitmap]:[data.buffer]);
  }catch(error){
    if(token===previewVersion){
      editorPending=false;
      $('preview-status').textContent=error.message||'Preview unavailable';
      buttonState();
    }
  }
}
let auxiliaryWorkspace=null;
function setWorkspace(next,keepRecipe=false){
  if(running||!workspaceCopy[next])return;
  if(!keepRecipe&&activeRecipe){activeRecipe=null;if(preferredFormats.compress==='svg')preferredFormats.compress='webp';refreshRecipes();}
  auxiliaryWorkspace?.hide();$('processing-workspace').hidden=false;
  $('studio-open').classList.remove('active');$('studio-open').removeAttribute('aria-current');$('updates-open').classList.remove('active');$('updates-open').removeAttribute('aria-current');
  $('document-options').hidden=!['compress','convert','vectorize'].includes(next);
  if(next!=='vectorize')closeVectorEditor();
  // Replacing in place must keep the original file format. Switching to a
  // conversion workspace uses images-only export instead of overwriting.
  if(next!=='compress'&&mode()==='replace')
    document.querySelector('[name="folder-mode"][value="images"]').checked=true;
  workspaceMode=next;document.documentElement.dataset.activeWorkspace=next;renderMetadataEditor();
  const [title,settingsTitle]=workspaceCopy[next];
  $('workspace-title').textContent=title;$('settings-title').textContent=settingsTitle;
  document.querySelectorAll('button[data-workspace]').forEach(el=>{
    el.classList.toggle('active',el.dataset.workspace===next);
    el.setAttribute('aria-current',el.dataset.workspace===next?'page':'false');
  });
  syncOutputFormats();updateVideoControls();buttonState();$('processing-presets').hidden=!presetWorkspaces.includes(next);
  if(next==='video' || next==='compress')refreshVideoEngine();
}
function updatePreviewSplit(){
  const value=$('compare-slider').value;
  $('original-layer').style.clipPath='inset(0 '+(100-value)+'% 0 0)';
  $('comparison-line').style.left=value+'%';$('comparison-handle').style.left=value+'%';
}
const bytes = n => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
function notice(message) { $('notice').textContent = message; }
function buttonState() {
  const containsVideo=!!activeRecipe||items.some(item=>item.kind==='video'||item.format==='ico');
  if(containsVideo && mode()==='replace')
    document.querySelector('[name="folder-mode"][value="copy"]').checked=true;
  const replacing = mode() === 'replace';
  const eligible=eligibleItems();
  $('compress').disabled = running || scanning || editorPending ||
    (!replacing && !output) || !eligible.length;
  const amount=eligible.length+' file'+(eligible.length===1?'':'s');
  const label=replacing?'Replace original images':
    eligible.length && eligible.every(i=>i.status==='done')?'Export again':
    workspaceMode==='vectorize' && $('format').value==='svg'?'Export '+eligible.length+' SVG'+(eligible.length===1?'':'s'):
    workspaceMode==='convert'?'Convert '+amount:
    workspaceMode==='video'?'Compress '+eligible.length+' video'+(eligible.length===1?'':'s'):
    'Compress '+amount;
  $('compress').innerHTML=icon('upload')+' '+label;
  $('clear').disabled = running || scanning || (!items.length && !folderRoots.length&&!pendingPdfs.length);
  $('new-batch').hidden = !items.length && !folderRoots.length&&!pendingPdfs.length;
  $('new-batch').disabled = running || scanning;
  $('new-batch').innerHTML = icon('refresh') + ' ' +
    (items.length && items.every(item => item.status === 'done') ? 'New batch' : 'Clear all');
  $('add').disabled = running || scanning;
  $('add').innerHTML=icon('upload')+' Add media';
  $('add-sidebar').innerHTML=icon('upload')+' Add media';
  $('add-folder').disabled = running || scanning;
  $('pdf-import-toggle').disabled=running||scanning;
  $('pdf-pending-note').hidden=!pendingPdfs.length;$('pdf-pending-note').textContent=pendingPdfs.length+' PDF(s) waiting — enable extraction to add their pictures.';
  $('drop').disabled = running || scanning;
  $('add-sidebar').disabled=running||scanning;
  document.querySelectorAll('button[data-workspace]').forEach(el=>el.disabled=running);
  $('folder-modes').disabled = running || scanning;
  $('settings').disabled = running;
  updateProvenanceBanner();
  $('total').textContent = items.length ? `${items.filter(i=>i.kind!=='video').length} image(s) · ${items.filter(i=>i.kind==='video').length} video(s) · ${bytes(items.reduce((s, i) => s + i.size, 0))}` : 'No files added yet';
  $('count').textContent = items.length;
  $('empty-note').hidden = items.length > 0;
  $('drop').hidden=items.length>0;
  $('preview-stage').classList.toggle('is-empty',!items.length);
  $('quick-panel').hidden = !isFolderBatch();
  document.querySelector('[name="folder-mode"][value="replace"]').disabled=containsVideo;
  updateVideoControls();
  $('folder-count').textContent = `${folderRoots.length} folder${folderRoots.length === 1 ? '' : 's'}`;
  $('source-folders').textContent = folderRoots.map(root => root.name).join(' · ');
  const actuallyReplacing=mode()==='replace';
  $('output-controls').hidden = actuallyReplacing;
  $('replace-warning').hidden = !actuallyReplacing;
  $('format').disabled = actuallyReplacing;
  $('action-note').textContent = scanning ? 'Scanning…' :
    (!replacing && eligible.length && !output) ? 'Choose an output folder.' :
    workspaceMode==='video' && !eligible.length ? 'Add videos to begin.' :
    eligible.some(i=>i.kind==='video') && !videoEngineReady ? 'Video compression unavailable.' : '';
  if(workspaceMode==='metadata'){$('compress').disabled=running||scanning||!api?.saveMetadataSidecar||!metadataEligible()||!selectedItem()?.metadataRead;$('compress').innerHTML=icon('upload')+' Save XMP sidecar';$('action-note').textContent=metadataEligible()?'Original file is unchanged.':'Select a JPEG, PNG, WebP, AVIF or HEIC image.';}
  updateMetadataControls();
  $('action-note').hidden = !$('action-note').textContent;
  const editable=workspaceMode==='vectorize' && $('format').value==='svg' &&
    !!selectedItem() && (selectedItem().format!=='svg' || selectedItem().canEditSvg) &&
    selectedItem().size<=32*1024*1024 && !replacing;
  $('vector-edit-open').hidden=!editable || editorActive;
  $('vector-edit-open').disabled=!editable || scanning || running || editorPending;
}
function row(item) {
  const el=document.createElement('div');el.className='image-row';el.dataset.id=item.id;
  el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label','Preview '+item.name);
  el.onclick=()=>{if(!running)selectItem(item);};
  el.onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target===el){e.preventDefault();if(!running)selectItem(item);}};
  const thumb = document.createElement('div'); thumb.className = 'thumbnail'; thumb.innerHTML = icon(item.kind==='video'?'video':'image');
  const info = document.createElement('div'); info.className = 'image-info';
  const name = document.createElement('strong'); name.textContent = item.rootId ? item.relative : item.name; name.title = item.relative || item.name;
  const detail = document.createElement('span'); detail.className = 'detail'; detail.textContent = bytes(item.size);
  info.append(name, detail);
  const status = document.createElement('span'); status.className = 'status'; status.textContent = 'Ready';
  const remove = document.createElement('button'); remove.className = 'remove'; remove.innerHTML = icon('x'); remove.setAttribute('aria-label', `Remove ${item.name}`);
  remove.onclick=async e=>{e.stopPropagation();if(running)return;
    items=items.filter(i=>i!==item);await api.forgetImages([item.id]);
    if(item.url){URL.revokeObjectURL(item.url);urls.delete(item.url);}
    el.remove();
    folderRoots = folderRoots.filter(root => items.some(entry => entry.rootId === root.id));
    if (!isFolderBatch() && document.querySelector('[name="folder-mode"][value="replace"]').checked)
      document.querySelector('[name="folder-mode"][value="images"]').checked = true;
    syncOutputFormats();
    if(selectedId===item.id)selectItem(items[0]||null);else buttonState();
  };
  el.append(thumb, info, status, remove); item.el = el;
  return el;
}
async function add(result) {
  pendingPdfs=pendingPdfs.filter(p=>!(result.resolvedPending||[]).includes(p.id));
  for(const entry of result.pending||[])if(!pendingPdfs.some(p=>p.id===entry.id))pendingPdfs.push(entry);
  if(result.autoPdf&&!activeRecipe){$('pdf-import-toggle').checked=true;if(!['compress','convert','vectorize'].includes(workspaceMode))setWorkspace('convert');}
  if(!activeRecipe&&((result.autoEps&&result.files.every(f=>f.format==='svg'))||(result.autoPdf&&result.files.length&&result.files.every(f=>f.pageArtwork&&f.format==='svg')))&&result.files.length&&!items.length){setWorkspace('vectorize');$('remove-bg').checked=false;$('format').value='svg';}
  const firstFolder = !folderRoots.length && result.roots?.length;
  folderRoots.push(...(result.roots || []));
  let duplicates = 0;
  for (const file of result.files) {
    const existing = items.find(i => i.key === file.key);
    if (existing && !existing.rootId && file.rootId) {
      api.forgetImages([existing.id]); existing.el.remove(); items = items.filter(item => item !== existing);
      if (existing.url) { URL.revokeObjectURL(existing.url); urls.delete(existing.url); }
    } else if (existing) { duplicates++; api.forgetImages([file.id]); continue; }
    const item = { ...file, status: 'ready' }; items.push(item); $('queue').append(row(item));
  }
  if (firstFolder && isFolderBatch()) {
    document.querySelector('[name="folder-mode"][value="copy"]').checked = true;
    if(!activeRecipe){setWorkspace(items.every(item=>item.kind==='video')?'video':'compress');$('format').value='original';$('format').onchange();}else syncOutputFormats();
  } else {
    if (!isFolderBatch() && document.querySelector('[name="folder-mode"][value="replace"]').checked)
      document.querySelector('[name="folder-mode"][value="images"]').checked = true;
    syncOutputFormats();
  }
  $('summary').hidden=true;updateVideoControls();buttonState();
  if(!selectedItem()&&items.length)selectItem(items[0]);
  notice([result.ignored ? `${result.ignored} unsupported or oversized file(s) excluded from compression.` : '', result.skipped ? `${result.skipped} symbolic links or special files skipped.` : '', duplicates ? `${duplicates} duplicate image(s) skipped.` : '', ...(result.warnings || []), !items.length && folderRoots.length ? 'No supported media found in the selected folders.' : ''].filter(Boolean).join(' '));
}
async function importFiles(load) { if (running || scanning) return; scanning = true; buttonState(); try { await add(await load()); } catch (e) { notice(e.message); } finally { scanning = false; buttonState(); if(selectedItem()) queuePreview(); } }
async function pick() { if (!api) { notice('Open the desktop app to select media and output folders.'); return; } await importFiles(() => api.pickImages(workspaceMode==='metadata',$('pdf-import-toggle').checked)); }
$('add').onclick=pick;$('add-sidebar').onclick=pick;$('drop').onclick=pick;
document.querySelectorAll('button[data-workspace]').forEach(el=>el.onclick=()=>setWorkspace(el.dataset.workspace));
$('compare-slider').oninput=updatePreviewSplit;
$('vector-move-mode').onclick=()=>{
  if(!editorActive||!editorSelection||!currentVectorEditor())return;
  editorMoveMode=!editorMoveMode;editorShapeDrag=null;
  if(editorMoveMode){
    editorPointMode=false;editorPointSelection=null;editorPointDrag=null;
    editorInsertMode=false;editorColorPick=false;
    $('preview-stage').classList.remove('picking-source-color');
    previewPanMode=false;renderZoom();
  }
  renderShapeOverlay();
  $('preview-status').textContent=editorMoveMode
    ? 'Drag the selected shape or use arrow keys to move it'
    : 'Editable preview ready';
};
$('vector-point-mode').onclick=()=>{
  if(!editorSelection || !currentVectorEditor())return;
  editorPointMode=!editorPointMode;
  editorMoveMode=false;editorShapeDrag=null;
  editorPointSelection=null;editorPointDrag=null;editorInsertMode=false;editorColorPick=false;
  $('preview-stage').classList.remove('picking-source-color');
  if(editorPointMode){previewPanMode=false;renderZoom();}
  renderShapeOverlay();
};

$('vector-add-point').onclick=()=>{
  if(!editorActive||!editorPointMode||!editorSelection)return;
  editorInsertMode=!editorInsertMode;
  editorColorPick=false;
  renderShapeOverlay();
  $('preview-status').textContent=editorInsertMode
    ? 'Click near the selected path edge to insert an anchor'
    : 'Editable preview ready';
};
$('vector-remove-point').onclick=()=>{
  if(!editorActive || !editorPointMode || !editorPointSelection ||
     editorPointSelection.role!=='anchor')return;
  const doc=currentVectorEditor(),shape=doc?.shapes.find(s=>s.id===editorSelection);
  if(!shape)return;
  try{
    const d=deleteVectorPathPoint(shape.d,editorPointSelection.index);
    if(modifyVectorShape(doc,shape.id,{d})){
      editorPointSelection=null;afterShapeEdit();
    }
  }catch(e){notice(e.message);}
};
function changeSelectedSegment(style){
  if(!editorActive||!editorPointMode||editorPointSelection?.role!=='anchor')return;
  const doc=currentVectorEditor(),shape=doc?.shapes.find(s=>s.id===editorSelection);
  if(!shape)return;
  try{
    const d=setVectorPathSegmentType(shape.d,editorPointSelection.index,style);
    if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
  }catch(e){notice(e.message);}
}
$('vector-straight').onclick=()=>changeSelectedSegment('line');
$('vector-curve').onclick=()=>changeSelectedSegment('curve');
$('vector-optimize').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc)return;
  try{
    const result=optimizeVectorDocument(doc);
    if(result.changed){
      editorPointSelection=null;editorInsertMode=false;
      afterShapeEdit();
      notice('Optimized '+result.changed+' vector path'+(result.changed===1?'':'s')+
        ' · '+result.bytesSaved+' characters removed.');
    }else notice('No redundant points found.');
  }catch(e){notice(e.message);}
};
$('vector-eyedropper').onclick=()=>{
  if(!editorActive||!editorSelection)return;
  editorColorPick=!editorColorPick;
  editorInsertMode=false;
  if(editorColorPick){
    editorMoveMode=false;editorShapeDrag=null;
    editorPointMode=false;editorPointSelection=null;
    $('vector-overlay-toggle').checked=true;
  }
  $('preview-stage').classList.toggle('picking-source-color',editorColorPick);
  renderShapeOverlay();
  if(editorColorPick)$('preview-status').textContent='Click a source color in the preview';
};
$('vector-overlay-toggle').onchange=updateSourceOverlay;
$('vector-overlay-opacity').oninput=updateSourceOverlay;
$('vector-only-small').onchange=()=>{
  inspectorPage=0;renderShapeInspector();
};
$('vector-shape-prev').onclick=()=>nextEditorShape(-1);
$('vector-shape-next').onclick=()=>nextEditorShape(1);
$('vector-shape-focus').onclick=focusEditorShape;
$('vector-inspector-back').onclick=()=>{
  inspectorPage=Math.max(0,inspectorPage-1);renderShapeInspector();
};
$('vector-inspector-forward').onclick=()=>{
  inspectorPage++;renderShapeInspector();
};
$('vector-edit-open').onclick=openShapeEditor;
$('vector-done').onclick=()=>{
  closeVectorEditor();buttonState();
};
function applySelectedFill(hex){
  const doc=currentVectorEditor();
  if(!doc || !editorSelection)return;
  if(!/^#[0-9a-fA-F]{6}$/.test(hex)){
    notice('Enter a six-digit hex color, such as #123456.');
    editorToolbar();
    return;
  }
  const ids=$('vector-match-colors').checked
    ? matchingShapeIds(doc,editorSelection) : [editorSelection];
  if(modifyVectorShapes(doc,ids,{fill:hex}))afterShapeEdit();
  else editorToolbar();
}
$('vector-shape-color').onchange=()=>applySelectedFill($('vector-shape-color').value);
$('vector-shape-hex').onchange=()=>applySelectedFill($('vector-shape-hex').value.trim());
$('vector-delete-shape').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc || !editorSelection)return;
  const ids=$('vector-match-colors').checked
    ? matchingShapeIds(doc,editorSelection) : [editorSelection];
  if(modifyVectorShapes(doc,ids,{hidden:true}))afterShapeEdit();
};
$('vector-undo').onclick=()=>{
  const doc=currentVectorEditor();
  if(doc && undoVectorEdit(doc))afterShapeEdit();
};
$('vector-redo').onclick=()=>{
  const doc=currentVectorEditor();
  if(doc && redoVectorEdit(doc))afterShapeEdit();
};
$('vector-reset').onclick=()=>{
  const doc=currentVectorEditor();
  if(!doc)return;
  resetVectorEdits(doc);editorSelection=null;afterShapeEdit();
};
document.addEventListener('keydown',event=>{
  if(!editorActive || event.target.closest('input,select,textarea') || event.altKey)return;
  const key=event.key.toLowerCase();
  if(editorMoveMode && editorSelection && !editorPointMode &&
     !event.metaKey && !event.ctrlKey &&
     ['arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
    const doc=currentVectorEditor();
    const shape=doc?.shapes.find(s=>s.id===editorSelection && !s.hidden);
    if(shape){
      const delta=event.shiftKey ? .25 : 1;
      const dx=key==='arrowleft'?-delta:key==='arrowright'?delta:0;
      const dy=key==='arrowup'?-delta:key==='arrowdown'?delta:0;
      try{
        const d=translateVectorPath(shape.d,dx,dy);
        if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
      }catch(error){notice(error.message);}
      event.preventDefault();
    }
  }else if(editorPointMode && editorPointSelection && !event.metaKey && !event.ctrlKey &&
     ['arrowleft','arrowright','arrowup','arrowdown'].includes(key)){
    const doc=currentVectorEditor();
    const shape=doc?.shapes.find(s=>s.id===editorSelection&&!s.hidden);
    let node=null;
    if(shape){
      try{
        node=vectorPathPoints(shape.d,480).nodes.find(candidate=>
          candidate.index===editorPointSelection.index &&
          candidate.role===editorPointSelection.role);
      }catch{ /* An oversized path cannot be nudged interactively. */ }
    }
    if(node){
      const delta=event.shiftKey ? .25 : 1;
      const dx=key==='arrowleft'?-delta:key==='arrowright'?delta:0;
      const dy=key==='arrowup'?-delta:key==='arrowdown'?delta:0;
      const d=moveVectorPathPoint(shape.d,node.index,node.role,node.x+dx,node.y+dy);
      if(modifyVectorShape(doc,shape.id,{d}))afterShapeEdit();
      event.preventDefault();
    }
  }else if(!event.metaKey && !event.ctrlKey && ['[',']'].includes(key)){
    event.preventDefault();nextEditorShape(key===']'?1:-1);
  }else if((event.metaKey||event.ctrlKey)&&key==='z'){
    event.preventDefault();
    if(event.shiftKey)$('vector-redo').click();
    else $('vector-undo').click();
  }else if(!event.metaKey && !event.ctrlKey && (key==='delete'||key==='backspace')){
    event.preventDefault();$('vector-delete-shape').click();
  }else if(key==='escape'&&!event.metaKey&&!event.ctrlKey){
    closeVectorEditor();buttonState();
  }
});
$('zoom-in').onclick=()=>setZoom(previewZoom+.5);
$('zoom-out').onclick=()=>setZoom(previewZoom-.5);
$('zoom-fit').onclick=()=>setZoom(1);
$('zoom-pan').onclick=()=>{previewPanMode=!previewPanMode;renderZoom();};
const previewStage=$('preview-stage');
previewStage.addEventListener('pointerdown',async event=>{
  if(!backgroundColorPick || event.button!==0)return;
  event.preventDefault();event.stopPropagation();
  backgroundColorPick=false;
  previewStage.classList.remove('source-color-picker');
  try{
    const [fx,fy]=stageImageFractions(event.clientX,event.clientY);
    const color=await sampleSourcePixel(fx,fy);
    $('bg-color-source').value='manual';
    $('bg-manual-controls').hidden=false;
    $('bg-color').value=color;
    notice('Selected background color: '+color);
    queuePreview();
  }catch(e){
    $('preview-status').textContent=e.message;
  }
},true);
previewStage.addEventListener('pointerdown',e=>{
  if(!previewPanMode||previewZoom<=1||!selectedItem()||e.button!==0)return;
  previewPointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:previewX,startY:previewY};
  previewStage.setPointerCapture(e.pointerId);
  previewStage.classList.add('dragging-pan');
  e.preventDefault();
});
previewStage.addEventListener('pointermove',e=>{
  if(!previewPointer||previewPointer.id!==e.pointerId)return;
  previewX=previewPointer.startX+e.clientX-previewPointer.x;
  previewY=previewPointer.startY+e.clientY-previewPointer.y;
  limitPan();renderZoom();
});
function endPan(e){
  if(!previewPointer||previewPointer.id!==e.pointerId)return;
  previewPointer=null;previewStage.classList.remove('dragging-pan');
}
previewStage.addEventListener('pointerup',endPan);
previewStage.addEventListener('pointercancel',endPan);
$('compare-view').onclick=()=>{
  $('preview-stage').classList.remove('result-only');
  $('compare-view').classList.add('selected');$('result-view').classList.remove('selected');
};
$('result-view').onclick=()=>{
  $('preview-stage').classList.add('result-only');
  $('result-view').classList.add('selected');$('compare-view').classList.remove('selected');
};
document.querySelectorAll('[data-trace]').forEach(el=>el.onclick=()=>{
  $('trace-detail').value=el.dataset.trace;
  document.querySelectorAll('[data-trace]').forEach(button=>button.classList.toggle('selected',button===el));
  queuePreview();
});
$('add-folder').onclick = () => api ? importFiles(() => api.pickFolders()) : notice('Open the desktop app to select folders.');
document.querySelectorAll('[name="folder-mode"]').forEach(el => el.onchange = () => { if(mode()==='replace')setWorkspace('compress');else{syncOutputFormats();buttonState();} });
window.addEventListener('dragover', e => { e.preventDefault(); if (!running) $('drop').classList.add('dragging'); });
window.addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('dragging'); });
window.addEventListener('drop', async e => { e.preventDefault(); $('drop').classList.remove('dragging'); if (running || !api) return; const files = [...e.dataTransfer.files]; if(!files.length)return; if(document.documentElement.dataset.activeWorkspace==='studio'||document.documentElement.dataset.activeWorkspace==='settings')setWorkspace('convert');await importFiles(() => api.dropImages(files,workspaceMode==='metadata',$('pdf-import-toggle').checked)); });
async function clearBatch() {
  if (!api || running || scanning) return;
  try {
    await api.clearInputs();
    for (const url of urls) URL.revokeObjectURL(url);
    urls.clear(); items = []; folderRoots = [];pendingPdfs=[];$('pdf-import-toggle').checked=activeRecipe?.values['pdf-import-toggle']===true;
    $('queue').replaceChildren(); $('summary').hidden = true;
    // A sampled matte belongs to the current batch, not to unrelated images
    // imported next. Keep manual choice while editing this batch only.
    if(!activeRecipe){$('bg-color-source').value='auto';$('bg-manual-controls').hidden=true;$('bg-color').value='#ffffff';}
    notice(''); syncOutputFormats(); selectItem(null); buttonState();
  } catch (e) { notice(e.message); }
}
$('clear').onclick = clearBatch;
$('new-batch').onclick = clearBatch;
$('folder').onclick = async () => { if (!api) return; try { const folder = await api.pickOutput(); if (folder) { output = folder; $('folder-label').textContent = folder.split(/[\\/]/).filter(Boolean).pop() || folder; $('folder').title = folder; buttonState(); } } catch (e) { notice(e.message); } };
function quality() { $('quality-value').innerHTML = `${$('quality').value}<span>%</span>`; document.querySelectorAll('[data-quality]').forEach(el => el.classList.toggle('selected', el.dataset.quality === $('quality').value));queuePreview(); }
$('quality').oninput = quality;
for(const key of metadataFields)$('meta-'+key).oninput=()=>{const item=selectedItem();if(workspaceMode==='metadata'&&item?.metadataDraft)item.metadataDraft[key]=$('meta-'+key).value;};
for(const name of Object.keys(iphoneModels))$('metadata-iphone').append(new Option(name,name));
$('metadata-iphone').onchange=()=>{const lenses=iphoneModels[$('metadata-iphone').value]||[];$('metadata-lens').replaceChildren(new Option('Choose camera',''),...lenses.map(name=>new Option(name,name)));};
$('metadata-apply-model').onclick=()=>{const item=selectedItem(),model=$('metadata-iphone').value,lens=$('metadata-lens').value;if(!item?.metadataDraft||running||!iphoneModels[model])return;Object.assign(item.metadataDraft,{cameraMake:'Apple',cameraModel:model});if(lens&&iphoneModels[model].includes(lens))Object.assign(item.metadataDraft,{cameraLensMake:'Apple',cameraLensModel:model+' '+lens});renderMetadataEditor(item);};
$('metadata-save-embedded').onclick=async()=>{const item=selectedItem();if(running||item?.format!=='jpg'||!item.metadataDraft||!api?.saveMetadataEmbedded)return;
 running=true;buttonState();renderMetadataEditor(item);try{const saved=await api.saveMetadataEmbedded({id:item.id,fields:{...item.metadataDraft}});if(saved)notice('Saved '+saved.filename+' · Original unchanged.');}catch(error){notice(error.message||'Could not save edited JPEG.');}finally{running=false;buttonState();renderMetadataEditor();}};
$('metadata-import').onclick=async()=>{
 const item=selectedItem();if(running||workspaceMode!=='metadata'||!item?.metadataDraft||!api?.openMetadataSidecar)return;
 running=true;buttonState();renderMetadataEditor(item);
 try{const xml=await api.openMetadataSidecar(item.id);if(xml!==null){const fields=parseSidecar(xml);item.metadataDraft={...item.metadataDraft,...fields};notice('Imported supported metadata fields into the draft. Original unchanged.');}}
 catch(error){notice(error.message||'Could not import XMP.');}
 finally{running=false;buttonState();renderMetadataEditor();}
};
$('metadata-clear-corrections').onclick=()=>{const item=selectedItem();if(running||workspaceMode!=='metadata'||!item?.metadataDraft)return;for(const key of correctionFields)delete item.metadataDraft[key];renderMetadataEditor(item);};
document.querySelectorAll('[data-quality]').forEach(el => el.onclick = () => { $('quality').value = el.dataset.quality; quality(); });
function currentResizeRecipe(){return $('resize').checked&&$('resize-mode').value!=='edge'?{mode:$('resize-mode').value,width:Number($('target-width').value),height:Number($('target-height').value)}:null;}
function resizeFields(){$('resize-options').hidden=!$('resize').checked;$('resize-edge').hidden=$('resize-mode').value!=='edge';$('resize-dimensions').hidden=$('resize-mode').value==='edge';queuePreview();}
$('resize').onchange=resizeFields;$('resize-mode').onchange=resizeFields;for(const id of ['target-width','target-height'])$(id).onchange=queuePreview;
$('limit-size').onchange=()=>{$('limit-options').hidden=!$('limit-size').checked;queuePreview();};
$('remove-bg').onchange=()=>{$('background-controls').hidden=!$('remove-bg').checked;queuePreview();};
document.querySelectorAll('[name="bg-mode"]').forEach(el => el.onchange = () => {
  const all = document.querySelector('[name="bg-mode"]:checked').value === 'all';
  $('bg-mode-hint').textContent = all
    ? 'Includes enclosed areas; may remove matching logo details.'
    : 'Outside edges only.';
  queuePreview();
});
$('bg-tolerance').oninput=()=>{$('bg-value').textContent=$('bg-tolerance').value;queuePreview();};
$('bg-color-source').onchange=()=>{
  $('bg-manual-controls').hidden=$('bg-color-source').value!=='manual';
  queuePreview();
};
$('bg-color').oninput=queuePreview;
$('bg-pick-source').onclick=()=>{
  if(!selectedItem()||running||scanning)return;
  if(!$('original-img').naturalWidth){
    $('preview-status').textContent='Original preview is still rendering.';
    return;
  }
  backgroundColorPick=true;setZoom(1);
  $('preview-stage').classList.add('source-color-picker');
  $('preview-status').textContent='Click the original image to sample its background';
};
['max-size','max-bytes','size-unit'].forEach(id=>{$(id).onchange=queuePreview;});
$('trace-detail').onchange=queuePreview;
for(const id of ['trace-mode','trace-colors','trace-resolution']){
  $(id).onchange=queuePreview;
}
for(const id of ['trace-smoothing','trace-corners','trace-cleanup']){
  $(id).oninput=()=>{
    $(id+'-value').textContent=$(id).value;
    queuePreview();
  };
}
$('trace-reset').onclick=()=>{
  $('trace-mode').value='auto';$('trace-colors').value='0';
  $('trace-resolution').value='standard';
  for(const id of ['trace-smoothing','trace-corners','trace-cleanup']){
    $(id).value='50';$(id+'-value').textContent='50';
  }
  queuePreview();
};
$('format').onchange = () => {
  const format = $('format').value;
  const svgPassthrough = format === 'svg' && items.length > 0 && items.every(item => item.format === 'svg');
  const lossless = format === 'png' || format === 'svg' || format === 'ico' ||
    (format === 'original' && items.length > 0 && items.every(item => ['png','svg','ico'].includes(item.format)));
  const opaque = format === 'jpg' || (format === 'original' && items.some(item => item.format === 'jpg'));
  // Preserve each workspace's last valid non-destructive output format.
  if(mode()!=='replace'&&availableFormats().includes(format))
    preferredFormats[workspaceMode]=format;
  $('quality').disabled = lossless;
  document.querySelectorAll('[data-quality]').forEach(el => el.disabled = lossless);
  $('quality-value').innerHTML = format === 'svg' ? '<span>Vector</span>' : lossless ? '<span>Lossless</span>' : `${$('quality').value}<span>%</span>`;
  $('trace-controls').hidden = workspaceMode==='video' || format !== 'svg' || svgPassthrough;
  $('compression-controls').hidden=workspaceMode==='video' || lossless;
  $('limit-section').hidden = workspaceMode==='video' || format === 'svg';
  $('advanced-settings').hidden = ['video','metadata'].includes(workspaceMode);
  $('resize-section').hidden=svgPassthrough||workspaceMode==='video';
  $('background-section').hidden = workspaceMode==='video' || opaque || svgPassthrough;
  $('preview-after-label').textContent=format==='svg'?'VECTOR':'RESULT';
  $('preview-badge').textContent=format==='svg'?'SVG · transparent':format==='original'?'Original format':format.toUpperCase()+(format==='jpg'?' · opaque':' · transparency');
  $('remove-bg').disabled = opaque || svgPassthrough;
  if ($('remove-bg').disabled && $('remove-bg').checked) { $('remove-bg').checked = false; $('remove-bg').onchange(); }
  $('format-hint').textContent = svgPassthrough ? 'Original SVG paths preserved.' :
    opaque ? 'JPEG does not support transparency.' : '';
  $('format-hint').hidden = !svgPassthrough && !opaque;
  queuePreview();buttonState();
};
async function encode(data, settings) {
  if (!worker) worker = new Worker(new URL('./codec.worker.js', import.meta.url), { type: 'module' });
  // SVG files must be decoded with an HTMLImageElement on the document thread.
  const bitmap = settings.sourceFormat === 'svg' ? await decodeSvgBitmap(data) : settings.sourceFormat==='ico'?await decodeIco(data):null;
  return new Promise((resolve, reject) => {
    worker.onmessage = event => event.data.error ? reject(new Error(event.data.error)) : resolve(event.data);
    worker.onerror = () => { worker.terminate(); worker = null; reject(new Error('The image worker stopped. Try a smaller image.')); };
    worker.postMessage({ bytes: data, bitmap, ...settings }, bitmap ? [data.buffer, bitmap] : [data.buffer]);
  });
}
function updateItem(item, text, state) { item.status = state; item.el.querySelector('.status').textContent = text; item.el.querySelector('.status').className = `status ${state}`; }
$('cancel').onclick = () => { stopped = true; api.stopPreparation(); api.stopVideo?.(); $('cancel').disabled = true; $('cancel').textContent = 'Stopping…'; };
$('compress').onclick = async () => {
 if(workspaceMode==='metadata'){const item=selectedItem();if(!metadataEligible(item)||!item.metadataRead||!api?.saveMetadataSidecar||running)return;running=true;buttonState();renderMetadataEditor(item);try{const saved=await api.saveMetadataSidecar({id:item.id,fields:{...item.metadataDraft}});if(saved)notice('Saved '+saved.filename+' · Original unchanged.');}catch(error){notice(error.message||'Could not save metadata.');}finally{running=false;buttonState();renderMetadataEditor();}return;}
 const maxSize = Number($('max-size').value);
  if (workspaceMode!=='video' && $('resize').checked && $('resize-mode').value==='edge' && (!Number.isInteger(maxSize) || maxSize < 64 || maxSize > 32768)) { notice('Enter a maximum edge between 64 and 32,768 pixels.'); $('max-size').focus(); return; }
  const maxBytes = workspaceMode!=='video' && $('format').value !== 'svg' && $('limit-size').checked ? Math.floor(Number($('max-bytes').value) * Number($('size-unit').value)) : null;
  if (workspaceMode!=='video' && maxBytes !== null && (!Number.isInteger(maxBytes) || maxBytes < 1024 || maxBytes > 512 * 1024 * 1024)) { notice('Set a file size between 1 KB and 512 MB.'); $('max-bytes').focus(); return; }
  const recipe=currentResizeRecipe();if(recipe&&(!Number.isInteger(recipe.width)||!Number.isInteger(recipe.height)||recipe.width<1||recipe.height<1||recipe.width>32768||recipe.height>32768||recipe.width*recipe.height>160000000)){notice('Enter valid target dimensions (maximum 160 megapixels).');return;}
  const settings = { resizeRecipe:recipe, format: $('format').value, quality: Number($('quality').value), maxSize: $('resize').checked ? maxSize : null, maxBytes, traceDetail: $('trace-detail').value, traceOptions:traceControls(), removeBackground: $('remove-bg').checked, bgTolerance: Number($('bg-tolerance').value), bgMode: document.querySelector('[name="bg-mode"]:checked').value, bgColor:$('bg-color-source').value==='manual'?$('bg-color').value:null };
  if (workspaceMode!=='video' && settings.removeBackground && settings.format === 'original' && eligibleItems().some(item => item.format === 'jpg')) { notice('JPEG cannot save transparency. Choose PNG, WebP, AVIF or SVG to remove the background.'); return; }
  const outputMode = mode();
  const eligible=eligibleItems();
  if(!eligible.length){notice('Add files supported by this tool first.');return;}
  if(eligible.some(item=>item.kind==='video')){
    const engine=await api.getVideoEngine();
    videoEngineReady=!!engine.available;videoEngineVersion=engine.version||'';
    videoEngineCodecs=engine.codecs||{};
    updateVideoChoices();updateVideoControls();
    if(!videoEngineReady){notice('Video compression is unavailable. Try restarting Chomp.');return;}
  }
  if(outputMode==='replace' && items.some(item=>!item.rootId || item.kind==='video'||item.format==='ico')){
    notice('Video files cannot be replaced in place. Choose Duplicate folder or Media only.');
    return;
  }
  closeVectorEditor();stopPreview();running=true;stopped=false;buttonState();notice('');$('summary').hidden=true;$('preview-status').textContent='Exporting…';
  $('compress').hidden = true; $('cancel').hidden = false; $('cancel').disabled = false; $('cancel').textContent = 'Stop'; $('progress-wrap').hidden = false;
  document.querySelectorAll('.remove').forEach(el => el.disabled = true);
  const pending = folderRoots.length || eligible.every(i => i.status === 'done') ? [...eligible] : eligible.filter(i => i.status !== 'done'); let completed = 0, failed = 0, original = 0, compressed = 0, batch = null, startupError = null;
  $('progress').value = 0;
  try {
    $('progress-text').textContent = outputMode === 'copy' ? 'Copying folder contents…' : 'Preparing output…'; $('progress-count').textContent = '';
    batch = await api.beginBatch({ ids: pending.map(item => item.id), mode: outputMode, maxBytes });
    for (const item of pending) {
      if (stopped) break;
      updateItem(item, 'Processing…', 'working');
      $('progress-text').textContent = item.kind==='video' ? 'Encoding video' : 'Processing images';
      $('progress-count').textContent = `${completed + failed + 1} / ${pending.length}`;
      try {
        if(item.kind==='video'){
          currentVideoProgress={ id:item.id, processed:completed+failed, total:pending.length };
          const saved=await api.compressVideo({
            id:item.id, batchId:batch.id,
            format:$('video-format').value, preset:$('video-preset').value,
            codec:$('video-codec').value
          });
          item.outputSize=saved.size;
          const savings=Math.round((1-item.outputSize/item.size)*100);
          updateItem(item, savings>=0 ? '−'+savings+'%' : '+'+Math.abs(savings)+'% larger','done');
          item.el.querySelector('.detail').textContent=bytes(item.size)+' → '+bytes(item.outputSize);
          item.el.title='Saved as '+saved.filename;
          completed++; original+=item.size;compressed+=item.outputSize;
          currentVideoProgress=null;
        } else {
        const data = await api.readImage(item.id);
        const inputSize = data.byteLength;
        const format = settings.format === 'original' ? item.format : settings.format;
        const cache=item.vectorEditor;
        let result;
        if(cache && cache.signature===vectorSignature() && format==='svg'){
          const hash=await sourceSha256(data);
          if(hash!==cache.sourceHash)
            throw new Error('Source image changed since editing. Remove and add the image again.');
          result={bytes:editedSvgBytes(cache.doc),width:cache.doc.width,height:cache.doc.height};
        }else{
          result=await encode(data, { ...settings, format, sourceFormat: item.format });
        }
        const saved = await api.saveImage({ id: item.id, batchId: batch.id, format, bytes: result.bytes });
        item.outputSize = result.bytes.byteLength;
        const saving = Math.round((1 - item.outputSize / inputSize) * 100);
        updateItem(item, saving >= 0 ? `−${saving}%` : `+${Math.abs(saving)}% larger`, 'done');
        item.el.querySelector('.detail').textContent = `${bytes(inputSize)} → ${bytes(item.outputSize)} · ${result.width} × ${result.height}`;
        item.el.title = `Saved as ${saved.filename}`;
        if (result.thumbnail) { if (item.url) { URL.revokeObjectURL(item.url); urls.delete(item.url); } const url = URL.createObjectURL(new Blob([result.thumbnail], { type: 'image/webp' })); urls.add(url); item.url = url; const img = document.createElement('img'); img.src = url; img.alt = ''; item.el.querySelector('.thumbnail').replaceChildren(img); }
        completed++; original += inputSize; compressed += item.outputSize;
        }
      } catch (error) {
        currentVideoProgress=null;
        if(stopped && item.kind==='video'){
          updateItem(item,'Stopped · retry','ready');
          item.el.querySelector('.detail').textContent=bytes(item.size);
          break;
        }
        failed++; updateItem(item, 'Failed · retry', 'error'); item.el.title = error.message;
        item.el.querySelector('.detail').textContent = error.message;
      }
      $('progress').value = (completed + failed) / pending.length * 100;
    }
  } catch (error) { startupError = error.message; notice(error.message); }
  finally {
    if (batch) await api.endBatch(batch.id);
    running = false;currentVideoProgress=null; if (worker) { worker.terminate(); worker = null; }
    $('compress').hidden = false; $('cancel').hidden = true; $('progress-wrap').hidden = true;
    document.querySelectorAll('.remove').forEach(el => el.disabled = false); buttonState(); $('format').onchange();
    const delta = original - compressed;
    $('summary').replaceChildren();
    const mark = document.createElement('span'); mark.className = 'summary-icon'; mark.innerHTML = icon('check');
    const text = document.createElement('div'); const title = document.createElement('strong'); title.textContent = startupError ? stopped ? 'Batch stopped' : 'Batch could not start' : stopped ? 'Batch stopped' : failed ? 'Processing finished with errors' : 'Processing complete';
    const detail = document.createElement('p'); detail.textContent = `${completed} ${outputMode === 'replace' ? 'replaced' : 'saved'}${failed ? ` · ${failed} failed` : ''}${completed ? ` · ${delta >= 0 ? bytes(delta) + ' saved' : bytes(-delta) + ' larger'} · ${bytes(original)} → ${bytes(compressed)}` : ''}${stopped ? ' · Remaining files stay in the queue.' : ''}`;
    text.append(title, detail); const open = document.createElement('button'); open.className = 'button secondary'; open.innerHTML = `${icon('folder')}Open folder`; open.onclick = () => api.showOutput().catch(e => notice(e.message));
    $('summary').append(mark,text);
     if(batch)$('summary').append(open);
     const next = document.createElement('button');
     next.type = 'button'; next.className = 'button secondary';
     next.innerHTML = icon('refresh') + ' New batch';
     next.onclick = clearBatch;
     $('summary').append(next);
     $('summary').hidden=false;
    if(selectedItem())queuePreview();
  }
};
let updateState = { version: '2.5.2', mode: 'unavailable', status: 'idle', availableVersion: null, progress: 0 };
let lastUpdateNotice = '';
let updateDialogOpen = false;
let updateReturnFocus = null;
let productSelection=new Set(),productVersion=null;function renderProductChoice(state){const split=['split-offer','split-downloading','split-ready'].includes(state.status),panel=$('updates-products');panel.hidden=!split;if(!split)return;const list=$('updates-product-list');if(productVersion!==state.availableVersion){productVersion=state.availableVersion;productSelection=new Set(state.productTrack==='converter'?['converter']:[]);}list.replaceChildren();for(const product of state.products||[]){const row=document.createElement('div');row.className='update-product-row';const title=document.createElement('strong');title.textContent=product.label;const detail=document.createElement('small');detail.textContent=Math.ceil(product.size/1048576)+' MB';const label=document.createElement('label');if(state.status==='split-ready'){const b=document.createElement('button');b.type='button';b.className='button secondary';b.textContent=product.opened?'Open installer again':'Open installer';b.onclick=async()=>{b.disabled=true;try{renderUpdateState(await api.openSplitProduct(product.id));}catch(e){$('updates-product-error').textContent=e.message;b.disabled=false;}};label.append(title,detail);row.append(label,b);}else{const check=document.createElement('input');check.type='checkbox';check.checked=productSelection.has(product.id);check.disabled=state.status!=='split-offer';check.onchange=()=>{if(check.checked)productSelection.add(product.id);else productSelection.delete(product.id);$('updates-product-download').disabled=!productSelection.size;};label.append(check,title,detail);row.append(label);}list.append(row);}$('updates-product-download').hidden=state.status!=='split-offer';$('updates-product-download').disabled=!productSelection.size;$('updates-product-skip').disabled=state.status==='split-downloading';$('updates-product-skip').textContent=state.status==='split-ready'?'Finish / skip remaining installers':'Skip this release';$('updates-product-error').textContent=state.error||'';}

function renderUpdateState(state) {
  if (!state || typeof state !== 'object') return;
  updateState = state;
  renderProductChoice(state);
  $('product-track').value=state.productTrack||'follow';$('product-track-panel').hidden=state.mode==='store';$('product-track').disabled=!api?.setProductTrack||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status);
  $('updates-channel').value=state.channel==='beta'?'beta':'stable';
  $('updates-channel').disabled=!api?.setUpdateChannel||state.mode==='store'||['checking','downloading','ready','installing','split-downloading','split-ready'].includes(state.status);
  $('updates-channel-panel').hidden=state.mode==='store';
  $('app-version').textContent = 'v' + state.version;
  $('updates-version').textContent = 'Chomp ' + state.version + (state.channel==='beta'?' · Beta channel':'');
  const available = ['available', 'downloading', 'ready','split-offer','split-downloading','split-ready'].includes(state.status);
  $('update-indicator').hidden = !available;$('update-indicator').textContent=['ready','split-ready'].includes(state.status)?'Ready':['downloading','split-downloading'].includes(state.status)?'Updating':'Update';$('update-indicator').title=available?'Chomp '+state.availableVersion+' available':'';$('updates-open').setAttribute('aria-label',available?'Settings — update '+state.availableVersion+' available':'Settings');
  const messages = {
    idle: 'Check for updates.',
    checking: 'Checking…',
    current: 'Up to date.',
    available: 'Version ' + state.availableVersion + ' is available.',
    downloading: 'Downloading…',
    installing: 'Preparing installation…',
    ready: 'Update downloaded.',
    error: state.error || 'Update check failed.',
    unavailable: 'Update checks are available in the installed app.',
    store: 'Updates are managed by Microsoft Store.',
    'move-required': 'Move Chomp to Applications to enable in-app updates.',
    'split-offer':'New standalone products are available. Choose which to install.', 'split-downloading':'Downloading and verifying selected installers…','split-ready':'Downloads verified. Open each chosen installer to complete installation.','split-skipped':'This product transition release was skipped.'
  };
  $('updates-message').textContent = messages[state.status] || 'Check for updates.';
  $('updates-progress-wrap').hidden = !['downloading','split-downloading'].includes(state.status);
  $('updates-progress').value = state.progress || 0;
  $('updates-percent').textContent = (state.progress || 0) + '%';
  $('updates-check').disabled = ['checking', 'downloading', 'ready', 'installing','split-downloading','split-ready'].includes(state.status) || ['unavailable', 'store'].includes(state.mode);
  $('updates-action').hidden = !['available', 'ready', 'move-required'].includes(state.status);
  $('updates-action').disabled = state.status === 'downloading' || running;
  $('updates-action').textContent = state.status === 'ready' ? 'Restart & install' :
    state.mode === 'mac-move' ? 'Move to Applications' :
    state.manualChannelDownload ? 'Get installer' : ['automatic', 'mac'].includes(state.mode) ? 'Download update' : 'Get update';
  $('updates-warning').hidden = !state.manualChannelDownload && state.mode !== 'manual' && state.mode !== 'mac-move';
  $('updates-warning').textContent = state.manualChannelDownload ? 'Portable builds require manual installation. Save your work before installing.' : state.mode === 'mac-move'
    ? 'Move Chomp to Applications once to enable in-app updates.'
    : state.mode === 'manual' ? 'Portable builds require manual installation.' : '';
  if (['available','ready','split-offer','split-ready'].includes(state.status) &&
      !updateDialogOpen && state.availableVersion && lastUpdateNotice !== state.availableVersion + ':' + state.status) {
    lastUpdateNotice = state.availableVersion + ':' + state.status;
    $('updates-toast-message').textContent = state.status.startsWith('split-')?'New Chomp product choices available':state.status === 'ready' ? 'Update ready to install' : 'Chomp ' + state.availableVersion + ' available';
    $('updates-toast').hidden = false;
  }
  if (state.status === 'move-required' && lastUpdateNotice !== 'move-required') {
    lastUpdateNotice = 'move-required';
    $('updates-toast-message').textContent = 'Move Chomp to Applications';
    $('updates-toast').hidden = false;
  }
  if (['current','idle','unavailable','store','split-skipped'].includes(state.status)) $('updates-toast').hidden = true;
}

function openUpdateDialog(section='updates') { updateDialogOpen=true;$('updates-toast').hidden=true;auxiliaryWorkspace?.openSettings(section); }
function closeUpdateDialog() {if(auxiliaryWorkspace?.closeSettingsOverlay())return;updateDialogOpen=false;setWorkspace(workspaceMode);}
$('updates-open').onclick = ()=>openUpdateDialog(['available','downloading','ready','split-offer','split-downloading','split-ready'].includes(updateState.status)?'updates':'general');
$('updates-toast-open').onclick = ()=>openUpdateDialog('updates');
$('updates-toast-dismiss').onclick = () => { $('updates-toast').hidden = true; };

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && updateDialogOpen) closeUpdateDialog();
});
$('product-track').onchange=async()=>{const select=$('product-track');select.disabled=true;try{renderUpdateState(await api.setProductTrack(select.value));lastUpdateNotice='';$('updates-toast').hidden=true;if(!['unavailable','store','mac-move'].includes(updateState.mode))renderUpdateState(await api.checkForUpdates());}catch(e){renderUpdateState(updateState);$('updates-message').textContent=e.message;}};
$('updates-channel').onchange=async()=>{
  const select=$('updates-channel'),next=select.value,old=updateState.channel||'stable';
  if(next==='beta'&&!window.confirm('Join the Chomp Beta Program? Preview versions may contain bugs.')){select.value=old;return;}
  select.disabled=true;
  try{renderUpdateState(await api.setUpdateChannel(next));lastUpdateNotice='';$('updates-toast').hidden=true;if(!['unavailable','store','mac-move'].includes(updateState.mode))renderUpdateState(await api.checkForUpdates());}
  catch(error){renderUpdateState(updateState);$('updates-message').textContent=error.message;}
};
$('updates-check').onclick = async () => {
  if (!api?.checkForUpdates) return;
  try { renderUpdateState(await api.checkForUpdates()); }
  catch (error) { $('updates-message').textContent = error.message; }
};
$('updates-product-download').onclick=async()=>{try{renderUpdateState(await api.downloadSplitProducts([...productSelection]));}catch(e){$('updates-product-error').textContent=e.message;}};
$('updates-product-skip').onclick=async()=>{try{renderUpdateState(await api.skipSplitUpdate());}catch(e){$('updates-product-error').textContent=e.message;}};
$('updates-action').onclick = async () => {
  if (!api) return;
  try {
    if (updateState.status === 'ready') await api.installUpdate();
    else if (updateState.status === 'available' || updateState.status === 'move-required') renderUpdateState(await api.downloadUpdate());
  } catch (error) { $('updates-message').textContent = error.message; }
};
if (api?.getUpdateState && api?.onUpdateStatus) {
  api.onUpdateStatus(renderUpdateState);
  api.getUpdateState().then(renderUpdateState).catch(error => {
    $('updates-message').textContent = error.message;
  });
} else {
  renderUpdateState(updateState);
}

// Personal preset library is local to the Chomp application profile.
const presetKey='chomp.processing-presets.v1';let recipes=[];try{const raw=localStorage.getItem(presetKey);if(raw)recipes=parseRecipes(raw);}catch(error){console.warn('Preset library:',error.message);}
function persistRecipes(next){localStorage.setItem(presetKey,JSON.stringify({version:1,presets:next}));recipes=next;refreshRecipes(activeRecipe?.id||'');}
function captureRecipe(name,description='',favorite=false,id=crypto.randomUUID()){const values={};for(const k of recipeFields){const el=$(k);values[k]=el.type==='checkbox'?el.checked:el.value;}return cleanRecipe({id,name,description,favorite,workspace:workspaceMode,media:activeRecipe?mediaRules(activeRecipe):undefined,values,bgMode:document.querySelector('[name="bg-mode"]:checked').value});}
function refreshRecipes(selected=''){const select=$('preset-select');select.replaceChildren(new Option('Choose a preset…',''),...[...recipes].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name)).map(p=>new Option((p.favorite?'★ ':'')+p.name,p.id)));select.value=selected;$('preset-summary').textContent=recipes.find(p=>p.id===selected)?presetSummary(recipes.find(p=>p.id===selected)):'Save your current settings to reuse them in one click.';}
function applyRecipe(p){
 if(running||scanning)return;const v=p.values;const folder=document.querySelector('[name="folder-mode"][value="copy"]');if(mode()==='replace')folder.checked=true;
 activeRecipe=p;const m=mediaRules(p);setWorkspace(m.images&&m.videos?'compress':m.videos?'video':v.format==='svg'?'vectorize':p.workspace==='video'?'convert':p.workspace,true);
 for(const k of recipeFields){if(k==='pdf-import-toggle'||k==='format'||!Object.hasOwn(v,k))continue;const el=$(k),value=v[k];if(el.type==='checkbox'){if(typeof value==='boolean')el.checked=value;}else if(el.tagName==='SELECT'){if([...el.options].some(o=>o.value===value))el.value=value;}else if(el.type==='color'){if(/^#[a-f0-9]{6}$/i.test(value))el.value=value;}else if(typeof value==='string'&&Number.isFinite(Number(value))&&value.trim()&&(!el.min||Number(value)>=Number(el.min))&&(!el.max||Number(value)<=Number(el.max)))el.value=value;}
 if([...$('format').options].some(o=>o.value===v.format))$('format').value=v.format;
 document.querySelector('[name="bg-mode"][value="'+p.bgMode+'"]').checked=true;
 for(const k of ['resize','limit-size','remove-bg','bg-color-source','format','video-codec'])$(k).onchange?.();document.querySelector('[name="bg-mode"]:checked').onchange?.();for(const k of ['bg-tolerance','trace-smoothing','trace-corners','trace-cleanup'])$(k).oninput?.();
 $('pdf-import-toggle').checked=v['pdf-import-toggle']===true;
 if($('pdf-import-toggle').checked&&pendingPdfs.length)$('pdf-import-toggle').onchange?.();
 refreshRecipes(p.id);notice('Workflow applied: '+p.name+' · '+(m.images?'Images':'')+(m.images&&m.videos?' + ':'')+(m.videos?'Videos':'')+'. Choose your output folder when ready.');queuePreview();buttonState();
}
const presetDialog=document.createElement('dialog');presetDialog.className='chomp-dialog preset-dialog';presetDialog.innerHTML='<header><h2>Personal presets</h2><button data-close aria-label="Close">×</button></header><section class="extras-body"><p class="hint">Save a complete processing recipe. Applying it never starts an export or overwrites originals.</p><label>Name<input id="preset-name" maxlength="80" placeholder="Isometrics · PNG 1080"></label><label>Description<textarea id="preset-description" maxlength="240" rows="2" placeholder="Optional notes"></textarea></label><label><input id="preset-favorite" type="checkbox"> Favorite</label><button id="preset-create" class="button primary" type="button">Save current settings as new preset</button><div id="preset-library"></div><div class="preset-transfer"><button id="preset-export" type="button">Export library</button><button id="preset-import" type="button">Import library</button><input id="preset-file" type="file" accept=".json,application/json" hidden></div><p id="preset-status" role="status"></p></section>';document.body.append(presetDialog);
const pq=id=>presetDialog.querySelector('#preset-'+id),presetStatus=msg=>pq('status').textContent=msg;
function manageRecipes(){pq('library').replaceChildren();for(const p of [...recipes].sort((a,b)=>Number(b.favorite)-Number(a.favorite)||a.name.localeCompare(b.name))){const row=document.createElement('div');row.className='preset-library-row';const title=document.createElement('strong');title.textContent=(p.favorite?'★ ':'')+p.name;const desc=document.createElement('small');desc.textContent=presetSummary(p)+(p.description?' · '+p.description:'');const actions=document.createElement('div');for(const [label,fn] of [['Apply',()=>{applyRecipe(p);presetDialog.close();}],['Edit workflow',()=>{presetDialog.close();wizard.open(p,'edit');}],['Replace settings',()=>{if(window.confirm('Replace the saved procedure with the current settings?')){persistRecipes(recipes.map(a=>a.id===p.id?captureRecipe(p.name,p.description,p.favorite,p.id):a));manageRecipes();}}],['Duplicate',()=>{if(recipes.length>=100)throw Error('Preset library is full.');persistRecipes([...recipes,{...p,id:crypto.randomUUID(),name:(p.name+' copy').slice(0,80)}]);manageRecipes();}],['Delete',()=>{if(window.confirm('Delete preset '+p.name+'?')){persistRecipes(recipes.filter(a=>a.id!==p.id));manageRecipes();}}]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{try{fn();}catch(error){presetStatus(error.message);}};actions.append(b);}row.append(title,desc,actions);pq('library').append(row);}}
function openPresets(save=false){if(running||scanning)return;pq('name').value='';pq('description').value='';pq('favorite').checked=false;delete pq('create').dataset.edit;pq('create').textContent='Save current settings as new preset';presetStatus('');manageRecipes();presetDialog.showModal();if(save)pq('name').focus();}
presetDialog.querySelector('[data-close]').onclick=()=>presetDialog.close();
$('preset-manage').onclick=()=>openPresets();$('preset-save').onclick=()=>openPresets(true);$('preset-select').onchange=()=>{const p=recipes.find(p=>p.id===$('preset-select').value);if(p)applyRecipe(p);else{activeRecipe=null;if(preferredFormats.compress==='svg')preferredFormats.compress='webp';refreshRecipes();syncOutputFormats();buttonState();queuePreview();}};
pq('create').onclick=()=>{try{const existing=recipes.find(p=>p.id===pq('create').dataset.edit),name=pq('name').value.trim();if(!name)throw Error('Enter a preset name.');if(!existing&&recipes.length>=100)throw Error('Preset library is full.');const p=existing?cleanRecipe({...existing,name,description:pq('description').value,favorite:pq('favorite').checked}):captureRecipe(name,pq('description').value,pq('favorite').checked);persistRecipes(existing?recipes.map(a=>a.id===p.id?p:a):[...recipes,p]);refreshRecipes(activeRecipe?.id||'');manageRecipes();delete pq('create').dataset.edit;pq('create').textContent='Save current settings as new preset';pq('name').value='';pq('description').value='';pq('favorite').checked=false;presetStatus('Saved '+p.name+'.');}catch(error){presetStatus(error.message);}};
pq('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,presets:recipes},null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='Chomp-presets.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);};
pq('import').onclick=()=>pq('file').click();pq('file').onchange=async()=>{const file=pq('file').files[0];pq('file').value='';if(!file)return;try{if(file.size>1024*1024)throw Error('Preset library exceeds 1 MB.');const incoming=parseRecipes(await file.text());if(recipes.length+incoming.length>100)throw Error('Import exceeds the 100-preset limit.');persistRecipes([...recipes,...incoming.map(p=>({...p,id:crypto.randomUUID()}))]);manageRecipes();presetStatus('Imported '+incoming.length+' presets.');}catch(error){presetStatus(error.message);}};
const wizard=mountPresetWizard({optionsFor:(key,workspace)=>{if(key==='format')return (workspace==='compress'?[...outputFormats.compress,'svg']:(outputFormats[workspace]||['png'])).map(k=>[k,optionLabels.get(k)||k]);return [...$(key).options].map(o=>[o.value,o.textContent]);},onSave:(p,mode)=>{if(mode!=='edit'&&recipes.length>=100)throw Error('Preset library is full.');persistRecipes(mode==='edit'?recipes.map(a=>a.id===p.id?p:a):[...recipes,p]);refreshRecipes(activeRecipe?.id||'');notice('Saved personal workflow: '+p.name+' — select it to apply.');}});
$('preset-wizard').onclick=()=>{if(!running&&!scanning)wizard.open();};
refreshRecipes();
setWorkspace('compress');updatePreviewSplit();buttonState();
auxiliaryWorkspace=mountExtras({api:settingsApi,createEditor:options=>mountStudio({...options,api:editorApi,importSelectedMedia:queueArtworkSource({selectedItem,readImage:api?.readImage})}),isBusy:()=>running||scanning,notify:notice,onShow:kind=>{if(kind==='settings-overlay'){updateDialogOpen=true;return;}if(kind==='studio'){updateDialogOpen=false;if(document.documentElement.dataset.platform==='darwin'&&studioSidebarBefore===null){studioSidebarBefore=sidebarCollapsed;setSidebarCollapsed(true,false);}}else{restoreStudioSidebar();updateDialogOpen=true;}$('processing-workspace').hidden=true;document.documentElement.dataset.activeWorkspace=kind;for(const el of document.querySelectorAll('button[data-workspace],#studio-open,#updates-open')){const active=el.id===(kind==='studio'?'studio-open':'updates-open');el.classList.toggle('active',active);el.setAttribute('aria-current',active?'page':'false');}},onHide:()=>{restoreStudioSidebar();updateDialogOpen=false;},onOverlayClose:()=>{updateDialogOpen=false;},onBack:()=>setWorkspace(workspaceMode),onDefaults:p=>{if(!running){$('quality').value=p.defaultQuality;quality();}}});
if(api){api.getPreferences().then(p=>{$('quality').value=p.defaultQuality??80;quality();if(p.startupWorkspace==='studio')auxiliaryWorkspace.openStudio();else if(workspaceCopy[p.startupWorkspace])setWorkspace(p.startupWorkspace);}).catch(e=>notice(e.message));$('pdf-import-toggle').onchange=async()=>{if(!$('pdf-import-toggle').checked||!pendingPdfs.length)return;const ids=pendingPdfs.map(p=>p.id);await importFiles(async()=>{const result=await api.extractPendingPdfs(ids);return result;});};}else $('pdf-import-toggle').disabled=true;
