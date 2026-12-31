import {
	AnimationMixer,
	Color,
	LoopOnce,
	MathUtils,
	Vector3
} from 'three';

import { Projector, RenderableFace } from '../renderers/Projector.js';

/**
 * Exports a still view or animation as standalone HTML with CSS playback.
 * Use `parseAsync()` with a renderer to capture fully rendered frames, or
 * `parse()` for resolution-independent CSS polygons in low-poly scenes.
 * Neither mode requires scripts or external assets for playback.
 *
 * The polygon mode supports solid colors, MeshBasicMaterial and flat diffuse
 * shading of Lambert, Phong and Standard materials with ambient and directional
 * lights. Textures, shadows, skinning and instancing require renderer capture.
 * Polygon projection inherits limitations of {@link Projector}, including
 * lack of support for camera layers and draw ranges. Depth sorting can
 * produce artifacts on intersecting meshes.
 * Output size grows with the number of visible faces and animation samples.
 *
 * ```js
 * const exporter = new HTMLExporter();
 * const html = exporter.parse( scene, camera, { animation: clip, fps: 24 } );
 * ```
 *
 * @three_import import { HTMLExporter } from 'three/addons/exporters/HTMLExporter.js';
 */
class HTMLExporter {

	/**
	 * Exports the scene using the camera's projection and aspect ratio.
	 *
	 * @param {Scene} scene - The scene to export.
	 * @param {(PerspectiveCamera|OrthographicCamera)} camera - The camera.
	 * @param {Object} [options] - Export options.
	 * @param {AnimationClip} [options.animation] - A looping animation rooted at the scene.
	 * @param {number} [options.fps=24] - The number of samples per second.
	 * @return {string} The HTML document.
	 */
	parse( scene, camera, { animation = null, fps = 24 } = {} ) {

		const duration = animation !== null ? animation.duration : null;
		const frameCount = getFrameCount( duration, fps );

		const projection = camera.projectionMatrix.elements;
		const aspect = Math.abs( projection[ 5 ] / projection[ 0 ] );
		const projector = new Projector();
		const mixer = animation !== null ? new AnimationMixer( scene ) : null;
		const tracks = [];
		const hidden = 'background:transparent;clip-path:none';

		try {

			if ( mixer ) mixer.clipAction( animation ).play();

			for ( let i = 0; i < frameCount; i ++ ) {

				if ( mixer ) mixer.setTime( i * duration / frameCount );

				const { elements, lights } = projector.projectScene( scene, camera, true, true );
				const frame = renderFrame( elements, lights );

				// Reuse one element per depth-sorted slot, keeping only changed samples.
				const count = Math.max( tracks.length, frame.length );

				for ( let j = 0; j < count; j ++ ) {

					const style = frame[ j ] || hidden;

					if ( tracks[ j ] === undefined ) {

						const first = i === 0 ? style : hidden;
						tracks.push( { first, previous: first, keyframes: '' } );

					}

					const track = tracks[ j ];

					if ( style !== track.previous ) {

						track.keyframes += `${ 100 * i / frameCount }%{${ style }}`;
						track.previous = style;

					}

				}

			}

		} finally {

			if ( mixer ) {

				mixer.stopAllAction();
				if ( scene.matrixWorldAutoUpdate ) scene.updateMatrixWorld();

			}

		}

		const background = scene.background && scene.background.isColor ? '#' + scene.background.getHexString() : 'transparent';
		let css = `body{margin:0;height:100vh;display:grid;place-items:center;background:${ background }}\n`;
		css += `main{position:relative;width:min(100vw,${ 100 * aspect }vh);aspect-ratio:${ aspect };overflow:hidden}\n`;
		css += 'span{position:absolute;inset:0}\n';

		// Step timing avoids interpolation between unrelated triangles. The inline
		// style supplies the initial frame, including when motion is reduced.
		let markup = '';
		let animations = '';

		for ( let i = 0; i < tracks.length; i ++ ) {

			const { first, keyframes } = tracks[ i ];

			if ( keyframes ) {

				animations += `#f${ i }{animation:f${ i } ${ duration }s steps(1) infinite}\n`;
				animations += `@keyframes f${ i }{${ keyframes }}\n`;

			}

			markup += `<span id="f${ i }" style="${ first }"></span>\n`;

		}

		if ( animations ) css += `@media (prefers-reduced-motion:no-preference){\n${ animations }}\n`;

		return createDocument( css, markup );

	}

	/**
	 * Captures the renderer's canvas as embedded images. This preserves the
	 * appearance of textures, shadows, skinning and post-processing,
	 * at the cost of a fixed resolution and a larger document.
	 *
	 * Use an idle renderer with a fixed canvas size. Load assets before export.
	 * A custom render callback must finish by drawing to the canvas. Its changes
	 * to application state are the caller's responsibility. Only properties
	 * bound by the supplied animation clip are restored.
	 *
	 * ```js
	 * const html = await exporter.parseAsync( scene, camera, { renderer, animation: clip } );
	 * ```
	 *
	 * @async
	 * @param {Scene} scene - The scene to export.
	 * @param {Camera} camera - The camera.
	 * @param {Object} options - Export options.
	 * @param {(WebGLRenderer|WebGPURenderer)} options.renderer - The renderer to capture.
	 * @param {AnimationClip} [options.animation] - An animation rooted at the scene.
	 * @param {number} [options.duration] - Seconds to capture. Defaults to the clip duration or a still frame.
	 * @param {number} [options.fps=24] - Samples per second.
	 * @param {boolean} [options.loop=true] - Repeat playback. Otherwise hold the final pose.
	 * @param {Function} [options.render] - Overrides renderer.render. Receives time and delta in seconds and may return a promise.
	 * @param {string} [options.type='image/webp'] - Frame format. Browsers fall back to PNG for unsupported formats.
	 * @param {number} [options.quality=0.9] - Encoding quality for lossy formats in [0, 1].
	 * @param {Function} [options.onProgress] - Called with the completed and total frame counts.
	 * @param {AbortSignal} [options.signal] - Aborts capture between frames.
	 * @return {Promise<string>} The HTML document.
	 */
	async parseAsync( scene, camera, options = {} ) {

		const {
			renderer, animation = null, duration = animation !== null ? animation.duration : null,
			fps = 24, loop = true, render, type = 'image/webp', quality = 0.9, onProgress, signal
		} = options;

		if ( ! renderer || ! renderer.domElement ) {

			throw new Error( 'THREE.HTMLExporter: A renderer with a canvas is required.' );

		}

		if ( ! Number.isFinite( quality ) || quality < 0 || quality > 1 ) {

			throw new Error( 'THREE.HTMLExporter: Quality must be between 0 and 1.' );

		}

		const steps = getFrameCount( duration, fps );
		const count = duration !== null && ! loop ? steps + 1 : steps;
		const mixer = animation !== null ? new AnimationMixer( scene ) : null;
		const frameAutoUpdate = renderer.frameAutoUpdate;
		const frames = [];

		if ( signal ) signal.throwIfAborted();

		if ( renderer.isWebGPURenderer ) await renderer.init();

		try {

			if ( renderer.isWebGPURenderer ) renderer.frameAutoUpdate = false;

			const action = mixer ? mixer.clipAction( animation ) : null;

			if ( action ) {

				if ( ! loop ) {

					action.setLoop( LoopOnce, 1 );
					action.clampWhenFinished = true;

				}

				action.play();

			}

			for ( let i = 0; i < count; i ++ ) {

				if ( signal ) signal.throwIfAborted();

				const time = duration === null ? 0 : i / steps * duration;
				const delta = i === 0 ? 0 : duration / steps;

				if ( action && ! action.paused ) mixer.setTime( time );
				if ( renderer.isWebGPURenderer ) renderer.updateFrame( delta );

				if ( render ) {

					await render( time, delta );

				} else {

					if ( renderer.getRenderTarget() !== null ) {

						throw new Error( 'THREE.HTMLExporter: Render to the canvas instead of a render target.' );

					}

					renderer.render( scene, camera );

				}

				// Snapshot before the browser presents and clears the drawing buffer.
				const url = await captureFrame( renderer.domElement, type, quality );
				frames.push( `<img alt="" src="${ url }">` );

				if ( onProgress ) onProgress( i + 1, count );

			}

			if ( signal ) signal.throwIfAborted();

		} finally {

			if ( renderer.isWebGPURenderer ) renderer.frameAutoUpdate = frameAutoUpdate;

			if ( mixer ) {

				mixer.stopAllAction();
				if ( scene.matrixWorldAutoUpdate ) scene.updateMatrixWorld();

			}

		}

		// Animate the layout position. Transforming a very wide strip
		// can produce blank frames in WebKit.
		const background = scene.background && scene.background.isColor ? '#' + scene.background.getHexString() : 'transparent';
		let css = `body{margin:0;overflow:hidden;background:${ background }}\nmain{position:relative;left:0;display:flex;width:100vw;height:100vh}\n`;
		css += 'img{width:100%;height:100%;flex:none;object-fit:contain}\n';

		if ( count > 1 ) {

			css += `@media (prefers-reduced-motion:no-preference){main{animation:play ${ duration }s steps(${ steps }) ${ loop ? 'infinite' : 'forwards' }}}\n`;
			css += `@keyframes play{to{left:-${ steps * 100 }%}}\n`;

		}

		return createDocument( css, frames.join( '\n' ) );

	}

}

function getFrameCount( duration, fps ) {

	const count = duration === null ? 1 : Math.ceil( duration * fps );

	if ( ! Number.isFinite( fps ) || fps <= 0 || ( duration !== null && ! Number.isFinite( duration ) ) || ! Number.isSafeInteger( count ) || count < 1 ) {

		throw new Error( 'THREE.HTMLExporter: Animation duration and fps must be positive and finite.' );

	}

	return count;

}

async function captureFrame( canvas, type, quality ) {

	const blob = canvas.convertToBlob ?
		await canvas.convertToBlob( { type, quality } ) :
		await new Promise( resolve => canvas.toBlob( resolve, type, quality ) );

	if ( ! blob ) throw new Error( 'THREE.HTMLExporter: Could not encode the canvas.' );

	return new Promise( ( resolve, reject ) => {

		const reader = new FileReader();
		reader.onload = () => resolve( reader.result );
		reader.onerror = () => reject( reader.error );
		reader.readAsDataURL( blob );

	} );

}

function createDocument( css, markup ) {

	return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>three.js</title>
<style>
${ css }</style>
</head>
<body>
<main>
${ markup }</main>
</body>
</html>`;

}

const _ambient = new Color();
const _color = new Color();
const _light = new Color();
const _contribution = new Color();
const _target = new Vector3();

function renderFrame( elements, lights ) {

	const frame = [];
	const directional = [];

	_ambient.setRGB( 0, 0, 0 );

	for ( const light of lights ) {

		if ( light.isAmbientLight ) {

			_ambient.add( _contribution.copy( light.color ).multiplyScalar( light.intensity ) );

		} else if ( light.isDirectionalLight ) {

			light.target.getWorldPosition( _target );

			directional.push( {
				direction: new Vector3().setFromMatrixPosition( light.matrixWorld ).sub( _target ).normalize(),
				color: light.color.clone().multiplyScalar( light.intensity )
			} );

		}

	}

	for ( const face of elements ) {

		if ( ! ( face instanceof RenderableFace ) ) continue;

		const material = face.material;
		if ( ! material.visible || ! material.color || ( material.transparent && material.opacity === 0 ) ) continue;

		const a = face.v1.positionScreen;
		const b = face.v2.positionScreen;
		const c = face.v3.positionScreen;
		const area = ( b.x - a.x ) * ( c.y - a.y ) - ( b.y - a.y ) * ( c.x - a.x );

		if ( area === 0 || ! Number.isFinite( area ) ) continue;

		_color.copy( material.color );

		// Projector samples the first vertex even when the color attribute is missing.
		if ( material.vertexColors && Number.isFinite( face.color.r ) ) _color.multiply( face.color );

		if ( material.isMeshLambertMaterial || material.isMeshPhongMaterial || material.isMeshStandardMaterial ) {

			_light.copy( _ambient );

			for ( const light of directional ) {

				const dot = face.normalModel.dot( light.direction ) * Math.sign( area );
				if ( dot > 0 ) _light.add( _contribution.copy( light.color ).multiplyScalar( dot ) );

			}

			_color.multiply( _light ).multiplyScalar( 1 / Math.PI );
			_color.add( _contribution.copy( material.emissive ).multiplyScalar( material.emissiveIntensity ) );

		}

		let color = '#' + _color.getHexString();

		if ( material.transparent ) {

			color += Math.round( MathUtils.clamp( material.opacity, 0, 1 ) * 255 ).toString( 16 ).padStart( 2, '0' );

		}

		// Overlap adjacent faces slightly to hide anti-aliasing seams.
		expand( a, b );
		expand( b, c );
		expand( c, a );

		frame.push( `background:${ color };clip-path:polygon(${ point( a ) },${ point( b ) },${ point( c ) })` );

	}

	return frame;

}

function expand( a, b ) {

	const x = b.x - a.x;
	const y = b.y - a.y;
	const scale = 0.0015 / Math.hypot( x, y );

	a.x -= x * scale;
	a.y -= y * scale;
	b.x += x * scale;
	b.y += y * scale;

}

function point( vertex ) {

	return `${ + ( 50 + vertex.x * 50 ).toFixed( 3 ) }% ${ + ( 50 - vertex.y * 50 ).toFixed( 3 ) }%`;

}

export { HTMLExporter };
