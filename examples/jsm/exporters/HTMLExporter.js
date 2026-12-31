import {
	AnimationMixer,
	Color,
	MathUtils,
	Vector3
} from 'three';

import { Projector, RenderableFace } from '../renderers/Projector.js';

/**
 * Exports a camera view of a low-poly scene as a standalone HTML document.
 * Each projected triangle becomes a CSS polygon. An optional animation clip
 * is sampled at export time and plays using CSS alone.
 *
 * Supports solid colors, MeshBasicMaterial and flat diffuse shading of Lambert,
 * Phong and Standard materials with ambient and directional lights. Textures,
 * shadows, skinning and instancing are not supported. Projection inherits the
 * limitations of {@link Projector}, including lack of support for camera layers
 * and draw ranges. Depth sorting can produce artifacts on intersecting meshes.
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

		const duration = animation !== null ? animation.duration : 0;
		const frameCount = animation !== null ? Math.ceil( duration * fps ) : 1;

		if ( ! Number.isFinite( fps ) || fps <= 0 || ! Number.isFinite( duration ) || ! Number.isSafeInteger( frameCount ) || frameCount < 1 ) {

			throw new Error( 'THREE.HTMLExporter: Animation duration and fps must be positive and finite.' );

		}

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
