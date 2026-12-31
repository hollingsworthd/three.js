# Scene Exporter

[Download the standalone app](https://github.com/hollingsworthd/three.js/raw/refs/heads/scene-exporter/scene-exporter/Scene-Exporter.html) and open the saved HTML file in a browser with JavaScript and WebGL 2 enabled. Everything runs locally. Exported pages play offline with HTML and CSS alone.

## Export an animation

1. Choose Lighthouse or Fabric study, or open a self-contained glTF 2.0 or GLB file with embedded buffers and images. The app includes Draco and Meshopt decoders. External resources and KTX2 textures are unsupported.
2. For imported models, select an animation clip or use the orbit camera. Drag to rotate, scroll to zoom and double-click to reset.
3. Choose the duration, frame rate, size and format. For a still frame, pause or scrub to the desired pose and choose **Still frame**.
4. Select **Export HTML**. Open the downloaded file to play the baked view. Reduced-motion settings show the first frame.

Rendered exports contain a sequence of embedded images. Short clips and lower resolutions use less memory. PNG retains transparency, while JPEG is suitable for opaque backgrounds. WebP is offered where the browser supports encoding it.

## Build from source

From the root of a checkout of this branch, run the following commands.

```sh
npm ci
node scene-exporter/bundle.mjs
```

The build writes `scene-exporter/Scene-Exporter.html` with the local Three.js library, importer, exporter, decoders and license notices. The interface and built-in scenes are in [src](./src).

For a separate, resolution-independent CSS polygon example, run `node scene-exporter/Sunbird.mjs`. Open the generated `scene-exporter/Sunbird.html` to see the animated hummingbird.

The [HTMLExporter addon](../examples/jsm/exporters/HTMLExporter.js) and [planet example](../examples/misc_exporter_html.html) are also available on the smaller [html-exporter branch](https://github.com/hollingsworthd/three.js/tree/html-exporter) prepared for upstream review.
