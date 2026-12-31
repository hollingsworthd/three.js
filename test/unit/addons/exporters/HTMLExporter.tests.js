import { assert, describe, expect, test } from 'vitest';

import {
	AmbientLight, AnimationClip, BufferGeometry, DirectionalLight, Float32BufferAttribute,
	Mesh, MeshBasicMaterial, MeshLambertMaterial, NumberKeyframeTrack, OrthographicCamera,
	PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer
} from 'three';
import { HTMLExporter } from '../../../../examples/jsm/exporters/HTMLExporter.js';

function createScene() {

	const scene = new Scene();
	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
	camera.position.z = 2;

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new Float32BufferAttribute( [ - 0.5, - 0.5, 0, 0.5, - 0.5, 0, 0, 0.5, 0 ], 3 ) );
	const mesh = new Mesh( geometry, new MeshBasicMaterial( { color: 0xff0000 } ) );
	mesh.name = 'triangle';
	scene.add( mesh );

	return { scene, camera, mesh };

}

describe( 'Addons', () => {

	describe( 'Exporters', () => {

		describe( 'HTMLExporter', () => {

			test( 'projects visible triangles into a standalone document in back-to-front order', () => {

				const { scene, camera, mesh } = createScene();
				const far = new Mesh( mesh.geometry, new MeshBasicMaterial( { color: 0x0000ff } ) );
				far.position.z = - 1;
				const hidden = mesh.clone();
				hidden.visible = false;
				scene.add( far, hidden );

				const html = new HTMLExporter().parse( scene, camera );

				assert.match( html, /<!doctype html>/i );
				assert.notMatch( html, /<script|<canvas|<svg|@keyframes|url\(/i );
				assert.lengthOf( html.match( /<span\b/g ), 2 );
				assert.match( html, /#0000ff[\s\S]*#ff0000/ );

				const polygon = html.match( /clip-path:\s*polygon\(([^)]+)\)/ )[ 1 ];
				const coords = polygon.match( /[\d.]+(?=%)/g ).map( Number );
				const expected = [ 25, 75, 75, 75, 50, 25 ];

				expected.forEach( ( value, i ) => assert.closeTo( coords[ i ], value, 0.2 ) );

			} );

			test( 'exports indexed faces and respects material transparency', () => {

				const scene = new Scene();
				const camera = new PerspectiveCamera( 60, 2, 0.1, 10 );
				camera.position.z = 2;

				const material = new MeshBasicMaterial( { color: 0x123456, opacity: 0, vertexColors: true } );
				scene.add( new Mesh( new PlaneGeometry(), material ) );

				const exporter = new HTMLExporter();
				const html = exporter.parse( scene, camera );
				assert.lengthOf( html.match( /#123456/g ), 2, 'opaque faces fall back to the material color' );
				assert.include( html, 'aspect-ratio:2' );

				material.transparent = true;
				assert.notInclude( exporter.parse( scene, camera ), '<span' );

				material.opacity = 0.5;
				assert.include( exporter.parse( scene, camera ), '#12345680' );

			} );

			test( 'bakes ambient and targeted directional light in linear color space', () => {

				const { scene, camera, mesh } = createScene();
				mesh.material = new MeshLambertMaterial();
				const light = new DirectionalLight( 0x00ff00, Math.PI );
				light.position.set( 1, 0, 0 );
				light.target.position.set( 1, 0, - 1 );
				scene.add( light, light.target, new AmbientLight( 0xff0000, Math.PI / 2 ) );

				assert.include( new HTMLExporter().parse( scene, camera ), '#bcff00' );

			} );

			test( 'samples a triangle entering the camera frustum and restores the original pose', () => {

				const { scene, camera, mesh } = createScene();
				mesh.position.x = 0.25;
				const track = new NumberKeyframeTrack( 'triangle.position[x]', [ 0, 0.5 ], [ 3, 0 ] );
				const animation = new AnimationClip( 'enter', 1, [ track ] );
				const html = new HTMLExporter().parse( scene, camera, { animation, fps: 2 } );

				assert.lengthOf( html.match( /<span\b/g ), 1 );
				assert.match( html, /clip-path:\s*none/ );
				assert.match( html, /50(?:\.0+)?%\s*\{[^}]*polygon\(/ );
				assert.notMatch( html, /<script/i );
				assert.strictEqual( mesh.position.x, 0.25 );

			} );

			test( 'captures rendered pixels, including the final pose for one-shot playback', async () => {

				const { scene, camera, mesh } = createScene();
				const renderer = new WebGLRenderer();
				renderer.setSize( 16, 16 );

				try {

					const track = new NumberKeyframeTrack( 'triangle.position[x]', [ 0, 1 ], [ 2, 0 ] );
					const animation = new AnimationClip( 'enter', 1, [ track ] );
					const html = await new HTMLExporter().parseAsync( scene, camera, {
						renderer, animation, fps: 2, loop: false, type: 'image/png'
					} );

					assert.notMatch( html, /<script|<canvas|https?:/i );
					assert.include( html, 'steps(2) forwards' );
					assert.include( html, 'prefers-reduced-motion' );

					const doc = new DOMParser().parseFromString( html, 'text/html' );
					const context = document.createElement( 'canvas' ).getContext( '2d' );
					const pixels = [];

					for ( const frame of doc.images ) {

						const image = new Image();
						image.src = frame.src;
						await image.decode();
						context.drawImage( image, 0, 0 );
						pixels.push( context.getImageData( 8, 8, 1, 1 ).data[ 0 ] );

					}

					assert.deepEqual( pixels, [ 0, 0, 255 ] );
					assert.strictEqual( mesh.position.x, 0 );

				} finally {

					renderer.dispose();

				}

			} );

			test( 'samples custom rendering at fixed intervals and restores the pose on cancellation', async () => {

				const { scene, camera, mesh } = createScene();
				const track = new NumberKeyframeTrack( 'triangle.position[x]', [ 0, 1 ], [ 0, 2 ] );
				const animation = new AnimationClip( 'move', 1, [ track ] );
				const renderer = { domElement: new OffscreenCanvas( 8, 8 ) };
				const context = renderer.domElement.getContext( '2d' );
				const controller = new AbortController();
				const samples = [];

				const result = new HTMLExporter().parseAsync( scene, camera, {
					renderer, animation, fps: 4, signal: controller.signal,
					async render( time, delta ) {

						await Promise.resolve();
						samples.push( [ time, delta, mesh.position.x ] );
						context.fillRect( 0, 0, 8, 8 );

					},
					onProgress( completed, total ) {

						assert.strictEqual( total, 4 );
						if ( completed === 2 ) controller.abort();

					}
				} );

				await expect( result ).rejects.toMatchObject( { name: 'AbortError' } );
				assert.deepEqual( samples, [[ 0, 0, 0 ], [ 0.25, 0.25, 0.5 ]] );
				assert.strictEqual( mesh.position.x, 0 );

			} );

			test( 'rejects invalid sampling parameters', () => {

				const { scene, camera } = createScene();
				const exporter = new HTMLExporter();
				const animation = new AnimationClip( 'clip', 1 );

				assert.throws( () => exporter.parse( scene, camera, { animation, fps: 0 } ) );
				assert.throws( () => exporter.parse( scene, camera, { animation, fps: Infinity } ) );
				assert.throws( () => exporter.parse( scene, camera, { animation: new AnimationClip() } ) );

			} );

		} );

	} );

} );
