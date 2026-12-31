// Run with Node.js to write Sunbird.html next to this script.
import { writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { HTMLExporter } from 'three/addons/exporters/HTMLExporter.js';

// Sunbird. Coordinates in the patterns below are measured on a 1200 × 750 artboard.
export function createScene() {

	const scene = new THREE.Scene();
	scene.background = new THREE.Color( 0xffedd4 );

	const camera = new THREE.OrthographicCamera( - 600, 600, 375, - 375, 1, 4000 );
	camera.position.z = 2000;

	const sun = new THREE.DirectionalLight( 0xfff6dc, Math.PI * 0.79 );
	sun.position.set( - 1, 3, 6 );
	scene.add( sun, new THREE.AmbientLight( 0xdcf6ff, Math.PI * 0.5 ) );

	const bird = new THREE.Group();
	bird.name = 'Sunbird';
	scene.add( bird );

	const materials = new Map();

	function pattern( parent, order, faces, pivotX = 600, pivotY = 375, shaded = false ) {

		for ( const [ color, ...vertices ] of faces ) {

			const position = [];
			for ( const [ x, y, z = 0 ] of vertices ) position.push( x - pivotX, pivotY - y, z );

			const geometry = new THREE.BufferGeometry();
			geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( position, 3 ) );
			geometry.computeVertexNormals();

			const key = color + ':' + shaded;
			if ( ! materials.has( key ) ) {

				const Material = shaded ? THREE.MeshLambertMaterial : THREE.MeshBasicMaterial;
				materials.set( key, new Material( { color, side: THREE.DoubleSide } ) );

			}

			const panel = new THREE.Mesh( geometry, materials.get( key ) );
			panel.renderOrder = order;
			parent.add( panel );

		}

	}

	// Sun and distant ridges.
	const disk = new THREE.Mesh( new THREE.CircleGeometry( 169, 28 ), new THREE.MeshBasicMaterial( { color: 0xffbb68 } ) );
	disk.position.set( 201, 67, - 500 );
	disk.renderOrder = - 4;
	scene.add( disk );

	pattern( scene, - 3, [
		[ 0xfffbec, [ 42, 312 ], [ 190, 296 ], [ 318, 312 ] ],
		[ 0xfffbec, [ 105, 321 ], [ 199, 320 ], [ 240, 325 ] ],
		[ 0xfffbec, [ 881, 191 ], [ 1020, 179 ], [ 1141, 191 ] ],
		[ 0xfffbec, [ 931, 202 ], [ 1011, 198 ], [ 1068, 202 ] ],
		[ 0xffd7ae, [ - 30, 488 ], [ 553, 713 ], [ - 30, 820 ] ],
		[ 0xffd7ae, [ 640, 790 ], [ 1260, 403 ], [ 1260, 790 ] ],
		[ 0xffd7ae, [ 103, 780 ], [ 737, 543 ], [ 1290, 780 ] ]
	] );
	pattern( scene, - 2, [
		[ 0xf6aa8e, [ - 40, 603 ], [ 174, 570 ], [ 711, 792 ] ],
		[ 0xf6aa8e, [ - 40, 603 ], [ 711, 792 ], [ - 40, 810 ] ],
		[ 0xe88d82, [ 174, 570 ], [ 711, 792 ], [ 393, 776 ] ],
		[ 0xf6aa8e, [ 502, 790 ], [ 977, 497 ], [ 1260, 790 ] ],
		[ 0xe88d82, [ 977, 497 ], [ 1260, 790 ], [ 866, 790 ] ]
	] );
	pattern( scene, - 1, [
		[ 0xb76875, [ - 40, 562 ], [ 429, 802 ], [ - 40, 802 ] ],
		[ 0xb76875, [ 338, 782 ], [ 1260, 522 ], [ 1260, 782 ] ],
		[ 0x864d68, [ 720, 790 ], [ 1260, 607 ], [ 1260, 790 ] ],
		[ 0x864d68, [ - 40, 671 ], [ 314, 789 ], [ - 40, 789 ] ]
	] );

	const farWing = new THREE.Group();
	farWing.name = 'FarWing';
	farWing.position.set( 26, 27, - 20 );
	bird.add( farWing );
	const hinge = [ 626, 348 ], knuckle = [ 604, 202, - 23 ], edge = [ 663, 205, - 8 ];
	pattern( farWing, 1, [
		[ 0x174d73, [ 542, 48 ], knuckle, edge ],
		[ 0x143452, [ 542, 48 ], knuckle, [ 514, 112 ] ],
		[ 0x1a5d7d, [ 514, 112 ], knuckle, [ 519, 181 ] ],
		[ 0x154762, [ 519, 181 ], knuckle, [ 542, 255 ] ],
		[ 0x104161, [ 542, 255 ], knuckle, hinge ],
		[ 0x17869a, hinge, knuckle, edge ],
		[ 0x46cdb8, hinge, edge, [ 665, 280 ] ]
	], 626, 348, true );

	const rump = [ 492, 450 ], flank = [ 537, 460 ];
	pattern( bird, 2, [
		[ 0x092941, [ 282, 583 ], rump, [ 441, 511 ] ],
		[ 0x226382, [ 282, 583 ], rump, [ 365, 488 ] ],
		[ 0x0a414d, [ 355, 603 ], [ 441, 511 ], flank ],
		[ 0x208c93, [ 441, 511 ], rump, flank ],
		[ 0x175978, [ 355, 603 ], flank, [ 438, 554 ] ]
	] );

	const back = [ 607, 317 ], shoulder = [ 636, 338 ], belly = [ 629, 444 ];
	const throat = [ 714, 369 ], neck = [ 663, 298 ], collar = [ 661, 392 ];
	const breast = [ 688, 414 ], sternum = [ 590, 411 ];
	pattern( bird, 3, [
		[ 0x173959, rump, flank, sternum ],
		[ 0x0b847b, rump, sternum, back ],
		[ 0x114c60, flank, belly, sternum ],
		[ 0x20b89c, back, shoulder, sternum ],
		[ 0x09a593, shoulder, collar, sternum ],
		[ 0x10cbc0, sternum, belly, collar ],
		[ 0x8cead1, collar, belly, breast ],
		[ 0xff594e, collar, breast, throat ],
		[ 0xe53041, shoulder, collar, throat ],
		[ 0xff8a4f, shoulder, neck, throat ],
		[ 0x08847f, back, neck, shoulder ]
	] );
	const forehead = [ 746, 271 ], crown = [ 695, 268 ], jaw = [ 731, 340 ];
	const bill = [ 766, 300 ], chin = [ 753, 321 ], cheek = [ 704, 320 ];
	pattern( bird, 4, [
		[ 0x0b706e, back, neck, crown ],
		[ 0x00a693, neck, crown, cheek ],
		[ 0x3bd6b0, crown, forehead, cheek ],
		[ 0x0b4454, cheek, forehead, bill ],
		[ 0x142e46, cheek, chin, bill ],
		[ 0xffba59, chin, cheek, jaw ],
		[ 0xf53a3a, cheek, jaw, throat ],
		[ 0xe11f42, neck, cheek, throat ],
		[ 0x19374a, bill, [ 1017, 248 ], [ 755, 312 ] ],
		[ 0x092239, chin, [ 1017, 248 ], [ 755, 312 ] ]
	] );
	pattern( bird, 5, [
		[ 0x08152a, [ 717, 295 ], [ 730, 289 ], [ 738, 302 ] ],
		[ 0x08152a, [ 717, 295 ], [ 738, 302 ], [ 724, 308 ] ]
	] );
	pattern( bird, 6, [
		[ 0xfffff1, [ 723, 296 ], [ 729, 294 ], [ 727, 300 ] ]
	] );

	const wing = new THREE.Group();
	wing.name = 'NearWing';
	wing.position.set( 14, 20, 32 );
	bird.add( wing );
	const root = [ 614, 355 ], wrist = [ 496, 187, 13 ], fold = [ 440, 257, 52 ];
	const elbow = [ 513, 322, 22 ], tip = [ 212, 79 ], rim = [ 383, 113, 12 ];
	const a = [ 228, 153 ], b = [ 255, 219 ], c = [ 302, 280 ], d = [ 369, 327 ], e = [ 460, 359, 24 ];
	pattern( wing, 8, [
		[ 0x66e9c6, tip, rim, wrist ],
		[ 0x0b9f9d, tip, wrist, fold ],
		[ 0x0b546f, tip, fold, [ 274, 146 ] ],
		[ 0x082f47, [ 274, 146 ], fold, a ],
		[ 0x177f92, a, [ 295, 204 ], fold ],
		[ 0x074158, [ 295, 204 ], b, fold ],
		[ 0x153759, b, [ 338, 264 ], fold ],
		[ 0x31748b, [ 338, 264 ], c, fold ],
		[ 0x0a5975, c, [ 405, 307, 16 ], fold ],
		[ 0x153552, [ 405, 307, 16 ], d, fold ],
		[ 0x0c3b5e, d, [ 461, 342, 24 ], fold ],
		[ 0x0f6e8d, [ 461, 342, 24 ], e, fold ],
		[ 0x1b7386, fold, e, elbow ],
		[ 0x12405e, elbow, e, root ],
		[ 0x169990, fold, elbow, wrist ],
		[ 0x40d6ab, wrist, elbow, root ],
		[ 0x8ce8b8, wrist, [ 575, 261 ], root ]
	], 614, 355, true );

	// Match both the position and velocity at the loop boundary.
	const time = Array.from( { length: 33 }, ( _, i ) => i / 16 );
	const stroke = time.map( t => 0.5 - 0.5 * Math.cos( Math.PI * t ) );
	const tracks = [];

	function rotate( object, pose ) {

		const keys = stroke.flatMap( w => new THREE.Quaternion().setFromEuler(
			new THREE.Euler( ...pose( w ), 'ZXY' )
		).toArray() );
		tracks.push( new THREE.QuaternionKeyframeTrack( object.name + '.quaternion', time, keys ) );

	}

	rotate( wing, w => [ w * ( 1.3 - 0.5 * w ), w * 0.46, w * 1.45 ] );
	rotate( farWing, w => [ - 0.85 * w, 0, w * ( 0.3 + 0.47 * w ) ] );
	const flight = time.flatMap( t => [ 0, 12 - 20 * Math.cos( t * Math.PI - 0.9 ), 0 ] );
	tracks.push( new THREE.VectorKeyframeTrack( 'Sunbird.position', time, flight ) );

	const animation = new THREE.AnimationClip( 'Hover', 2, tracks );
	return { scene, camera, animation };

}

const { scene, camera, animation } = createScene();
const html = new HTMLExporter().parse( scene, camera, { animation, fps: 30 } );
await writeFile( new URL( './Sunbird.html', import.meta.url ), html );
