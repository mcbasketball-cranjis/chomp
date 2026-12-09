# Chomp Agent Interface (2.7 beta)

Chomp exposes a local, deterministic, versioned file-job interface. The same codec worker, tracing engine, project validator and vector export engine used by the UI perform the work. No LLM, cloud image uploads, API key or per-image prompt is needed. Host agents still consume their own model tokens. Native agent execution is isolated from open Studio documents and from the user's preferences.

## Connect Codex or another local MCP client

The packaged MCP adapter is in the application resources at `chomp-agent/chomp-mcp.cjs`. Node.js is required for this adapter. Configure a local stdio MCP server using an absolute Chomp executable path and an explicitly authorized existing workspace directory. Example macOS configuration in Codex's MCP configuration:

```toml
[mcp_servers.chomp]
command = "node"
args = ["/Applications/Chomp.app/Contents/Resources/chomp-agent/chomp-mcp.cjs", "--app", "/Applications/Chomp.app/Contents/MacOS/Chomp", "--root", "/Users/you/website"]
tool_timeout_sec = 350
```

Windows: set the adapter path to the installed Chomp resources directory and `--app` to Chomp.exe (use escaped backslashes in TOML or forward slashes); set `--root` to your project directory. There is no global PATH modification. The adapter exposes two small tools, chomp_convert and chomp_studio, over the MCP 2025-11-25 handshake family. It does not start a network server. Host permission prompts and filesystem/sandbox restrictions still apply. Modern MCP clients must support legacy fallback.

Example user instruction: "Use Chomp to optimize the website photos to WebP and vectorize the logo. Keep originals and write into assets/optimized."

The agent should enumerate inputs using its own workspace tools, provide new absolute output paths (existing parent directory), and use a single batched call. Example tool arguments:

```json
{"jobs":[{"op":"web","input":"/project/images/hero.jpg","output":"/project/optimized/hero.webp"},{"op":"vectorize","input":"/project/images/logo.png","output":"/project/optimized/logo.svg","traceMode":"logo","detail":"detailed"}]}
```

For a folder of photos with the same settings, pass the options once: `{"batch":{"op":"web","inputs":["/project/images/hero.jpg","/project/images/team.png"],"outputDir":"/project/optimized","maxEdge":1600}}`. Same-name collisions are rejected; use explicit jobs to customize names. A sequence of Studio jobs can consume earlier outputs from the same call.

Results contain only status, output path, size and dimensions; no thumbnails, base64, pixel dumps, generated SVG source or model interpretation. Per-job errors do not stop subsequent jobs. Inspect includes concise layer indices and geometry for targeted project edits.

## Direct command protocol (without MCP)

Invoke the actual executable (not the installer), passing two absolute JSON paths:
```sh
/Applications/Chomp.app/Contents/MacOS/Chomp --chomp-agent /project/request.json /project/result.json
```
On Windows invoke Chomp.exe with the same arguments and wait for the process to exit (e.g. from a script with subprocess wait). Exit 0 means all jobs succeeded; exit 1 means failure or partial failure. Result and output files must not exist. Request: {"version":1,"jobs":[...]}.

Operations:
- convert: input, output, format (jpg/png/webp/avif/svg/ico); optional quality, maxEdge, maxBytes, background options.
- web: defaults WebP, 1600 px max edge, 82 quality; override format/quality/maxEdge/maxBytes.
- vectorize: SVG output, optional detail (simple/balanced/detailed), traceMode (auto/logo/artwork), traceOptions, background removal.
- studio.create: new .chomp from supported raster or editable SVG; vector:true traces raster to editable paths.
- studio.inspect: input .chomp; returns width, height, layer count and indexed layer geometry, not assets.
- studio.edit: input .chomp, new output .chomp, edits:[{"layer":0,"set":{"x":20,"opacity":0.8}}]. Existing locked layers are rejected; the resulting project is validated. Supported properties are explicitly allowlisted.
- video: input, output, format (mp4/mkv/mov/webm/gif), compatible codec (h264/hevc/av1/vp9/gif), preset (small/balanced/quality), optional maxBytes. Uses the installed FFmpeg engine and fails explicitly if a codec is unavailable.
- studio.export-raster: export a complete editable .chomp composition to PNG/JPEG/WebP/ICO, optionally width and height, maxEdge and quality. The same renderer and encoder are used by Studio. Documents keep editable layers and source files.
- studio.export-svg: visible vector-only .chomp project to new .svg. Unsupported project content fails rather than being silently flattened.

## Guardrails

Only explicit local file paths; no wildcard writes or arbitrary scripts. Maximum 100 jobs per batch, 64 MB raster source, 128 MB Studio project, 16 GB video source, 128 MB non-video output per file, five-minute execution limit. Parent directories must already exist. The MCP adapter restricts input and output to the configured workspace, canonicalizing paths. No source replacement. The direct CLI runs with the same OS file rights as its caller, so only invoke it through a trusted agent or shell. Neither interface bypasses system sandbox/permissions.

For 3.0, preserve this versioned contract while routing converter tools to Chomp Convert and editor tools to the installed licensed Chomp. The current 2.7 beta has neither separate desktop packaging nor a store entitlement system. Do not use this interface to provide access to the paid editor without store authorization.

## Not yet supported

PDF extraction, arbitrary canvas scripting, interactive GUI state, project-embedded metadata, MCP modern stateless protocol, automatic installation/registration or entitlement verification. Agents can still use existing desktop features manually where supported. The CLI and MCP interfaces require cross-platform integration validation before release.
