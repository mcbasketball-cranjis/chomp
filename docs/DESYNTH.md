# DeSynth integration (external engine)

Chomp can invoke a separately installed, trusted copy of [DeSynth](https://github.com/0xROOTPLS/DeSynth) for research, education and authorized evaluation. Its repository has no declared redistribution license; Chomp does not distribute the source, cached embeddings, model weights or Python dependencies. Obtain any necessary permissions before using or distributing the upstream material.

## Setup

Install DeSynth independently in accordance with its documentation, including its Python environment and model files. The upstream README describes an approximately 7.6 GB default transformer and another approximately 1.4 GB for the first model run. A compatible GPU and substantial RAM are recommended; Windows/macOS compatibility and resource use depend on the external installation. Only select a trusted script and Python executable: this runs external code with your user privileges. The first run may download model components; Chomp itself does not upload your images.

In Chomp, open DeSynth and choose **Connect DeSynth**. Select the local desynth.py and the Python executable belonging to its installed environment (on Windows, the Python .exe, not a batch file). Connection is retained for the current session only. Selecting the files verifies their existence, not installed dependencies or GPU capability.

- **DeSynth:** export only the externally processed PNG, with no Chomp resize, background removal or compression options.
- **Compress / Convert:** enable **Run DeSynth first** to run the same external processing before normal encoding. The toggle is off by default. SVGs and videos continue through their normal pipeline; the standalone tool accepts still JPG, PNG, WebP and AVIF inputs only.
- DeSynth is not run automatically for interactive previews; the original is displayed and the result is written on export.
- In-place replacement is disabled whenever DeSynth is active. Existing output-folder and batch handling applies. Each job uses a unique temporary input copy, validates the PNG header and cleans up its own temporary files. The Stop action cancels the active subprocess. The external engine is loaded separately for each image.

The upstream pipeline reconstructs pixels and outputs RGB. Transparency and image metadata may be lost, and visual details can change. Chomp does not perform SynthID detection, certify removal, or verify that the result is free of provenance markers. Do not use this tool to misrepresent an image's origin. No real-model inference or cross-platform GPU compatibility is asserted by the integration tests.
