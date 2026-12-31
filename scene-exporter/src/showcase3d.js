import * as THREE from 'three';

// A four-second miniature seascape. All geometry and textures are made locally.
export function createScene( renderer ) {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 28, 1.6, 0.1, 180 );
	const duration = 4;
	const tau = Math.PI * 2;
	const { sin, cos } = Math;
	let seed = 508;
	const random = () => ( seed = seed * 16807 % 2147483647 ) / 2147483647;

	function paint( w, h, draw ) {

		const canvas = document.createElement( 'canvas' );
		canvas.width = w;
		canvas.height = h;
		draw( canvas.getContext( '2d' ) );
		const texture = new THREE.CanvasTexture( canvas );
		texture.colorSpace = THREE.SRGBColorSpace;
		return texture;

	}

	scene.background = paint( 1536, 960, ctx => {

		const sky = ctx.createLinearGradient( 0, 0, 0, 240 );
		sky.addColorStop( 0, '#333676' );
		sky.addColorStop( 0.47, '#ad6498' );
		sky.addColorStop( 0.82, '#fc9991' );
		sky.addColorStop( 1, '#ffda99' );
		ctx.fillStyle = sky;
		ctx.fillRect( 0, 0, 1536, 960 );

		for ( let i = 0; i < 85; i ++ ) {

			const x = random() * 1536, y = random() * 125, r = random() * 1.9;
			ctx.fillStyle = 'rgba(255,231,214,0.8)';
			ctx.fillRect( x, y, r, r );

		}

		const glow = ctx.createRadialGradient( 317, 172, 0, 317, 172, 370 );
		glow.addColorStop( 0, '#ffdf8b' );
		glow.addColorStop( 0.45, '#ff9c5966' );
		glow.addColorStop( 1, '#ff914700' );
		ctx.fillStyle = glow;
		ctx.fillRect( 0, 0, 1536, 400 );

		ctx.beginPath();
		ctx.arc( 317, 172, 79, 0, tau );
		ctx.fillStyle = '#fff5bb';
		ctx.fill();

		for ( let i = 0; i < 24; i ++ ) {

			ctx.beginPath();
			ctx.ellipse( random() * 1536, 45 + random() * 162, 28 + 160 * random(), 1 + random() * 5, 0, 0, tau );
			ctx.fillStyle = i % 2 ? '#faab9b88' : '#fac6b057';
			ctx.fill();

		}

		for ( let layer = 0; layer < 2; layer ++ ) {

			ctx.beginPath();
			ctx.moveTo( 0, 320 );
			for ( let x = 0; x <= 1576; x += 20 ) {

				const h = ( 0.64 + 0.26 * cos( x * 0.014 ) + 0.18 * cos( x * 0.045 + 2 * layer ) + random() * 0.1 ) * Math.min( 1, Math.abs( x - 317 ) / 230 );
				ctx.lineTo( x, 211 - h * ( 45 - layer * 17 ) );

			}
			ctx.lineTo( 1576, 320 );
			ctx.fillStyle = layer === 0 ? '#ae6493bb' : '#774d88bc';
			ctx.fill();

		}

	} );

	const sun = new THREE.DirectionalLight( 0xffbf88, 3.5 );
	sun.position.set( - 6, 5.4, 1.5 );
	sun.castShadow = true;
	sun.shadow.mapSize.set( 1024, 1024 );
	Object.assign( sun.shadow.camera, { left: - 5, right: 5, top: 5, bottom: - 5, near: 0.1, far: 18 } );
	sun.shadow.normalBias = 0.015;
	sun.shadow.bias = - 0.00025;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const rim = new THREE.DirectionalLight( 0xff8893, 2.2 );
	rim.position.set( 4, 4, - 7 );
	scene.add( sun, rim, new THREE.HemisphereLight( 0xffe2ff, 0x778cde, 1.55 ) );

	function place( parent, obj, x, y, z ) {

		parent.add( obj );
		obj.position.set( x, y, z );
		return obj;

	}

	const mats = new Map();
	const glow = color => new THREE.MeshBasicMaterial( { color } );

	function mesh( parent, form, color, x, y, z ) {

		if ( typeof color === 'number' ) {

			if ( ! mats.has( color ) ) mats.set( color, new THREE.MeshStandardMaterial( { color, roughness: 0.72, flatShading: true } ) );
			color = mats.get( color );

		}

		const m = new THREE.Mesh( form, color );
		m.castShadow = m.receiveShadow = ! color.isMeshBasicMaterial;
		return place( parent, m, x, y, z );

	}

	const group = ( parent, ...xyz ) => place( parent, new THREE.Group(), ...xyz );
	const box = ( p, c, x, y, z, w, h, d ) => mesh( p, new THREE.BoxGeometry( w, h, d ), c, x, y, z );
	const cylinder = ( p, c, x, y, z, r1, r2, h, n = 20 ) => mesh( p, new THREE.CylinderGeometry( r1, r2, h, n ), c, x, y, z );
	const rock = ( p, c, x, y, z, w, h, d ) => {

		const m = mesh( p, new THREE.DodecahedronGeometry( 1 ), c, x, y, z );
		m.scale.set( w, h, d );
		m.rotation.y = tau * random();
		return m;

	};

	const navy = 0x192943, red = 0xe62e35, ivory = 0xfff1cb, brass = 0xff9f42;
	const gold = glow( 0xffdc72 ), white = glow( 0xfff9c6 );
	const rockColors = [ 0x494968, 0x423e5b, 0x6b5366, 0x383855, 0x5b597a ];
	// Distribute the water mesh in depth so the ripples have detail at the horizon.
	const columns = 224, rows = 284;
	const seaPlane = new THREE.PlaneGeometry( 1, 1, columns, rows );
	const vertices = seaPlane.attributes.position;
	const colors = new THREE.BufferAttribute( new Float32Array( vertices.count * 3 ), 3 );
	seaPlane.setAttribute( 'color', colors );
	colors.setUsage( THREE.DynamicDrawUsage );
	vertices.setUsage( THREE.DynamicDrawUsage );
	const sea = mesh( scene, seaPlane, new THREE.MeshBasicMaterial( { vertexColors: true, side: THREE.DoubleSide } ), 0, 0, 0 );
	const { smoothstep, lerp } = THREE.MathUtils;
	const orbit = 13.7, eye = 4.2, target = 2.26;
	const pitch = Math.atan2( eye - target, orbit );
	const scale = 2 * Math.tan( THREE.MathUtils.degToRad( camera.fov / 2 ) );

	for ( let j = 0; j <= rows; j ++ ) {

		const depth = 1 / lerp( 1 / 148, 1 / 9.6, j / rows );
		const width = ( depth * cos( pitch ) + eye * sin( pitch ) ) * camera.aspect * scale;
		for ( let i = 0; i <= columns; i ++ ) {

			vertices.setXYZ( j * ( columns + 1 ) + i, ( i / columns - 0.5 ) * width * 1.03, 0, orbit - depth );

		}

	}

	// Update real geometry and linear vertex colors. The reflected light follows
	// the sun in the sky texture as the camera sweeps around the island.
	function waves( yaw, t ) {

		sea.rotation.y = yaw;
		const cs = cos( yaw ), sn = sin( yaw );
		const tide = 1.73 + 0.09 * sin( t * 2 );

		for ( let j = 0; j <= rows; j ++ ) {

			const index = j * ( columns + 1 );
			const localZ = vertices.getZ( index );
			const depth = orbit - localZ;
			const v = 0.5 + ( depth * sin( pitch ) - eye * cos( pitch ) ) / ( depth * cos( pitch ) + eye * sin( pitch ) ) / scale;
			const far = smoothstep( v, 0.4, 0.74 );
			const haze = 0.68 * smoothstep( v, 0.69, 0.735 );
			const shimmer = 0.016 * sin( v * 480 + t * 3 );
			const strength = smoothstep( v, 0.08, 0.73 );

			for ( let i = 0; i <= columns; i ++ ) {

				const k = index + i;
				const localX = vertices.getX( k );
				const x = localX * cs + localZ * sn;
				const z = localZ * cs - localX * sn;
				const phase = z * 8 + t * 2 + 0.7 * sin( x * 3.7 - t );
				const wave = sin( phase ) + 0.65 * sin( phase * 2 + t * 3 + x * 3 ) + 0.33 * sin( z * 16 - 2 * t - x * 5 );
				vertices.setY( k, ( 1 - far ) * ( 0.018 * wave + 0.024 * sin( x * 4 + t * 2 + sin( z * 2 ) ) ) );

				const light = 0.57 + 0.28 * wave;
				const coast = Math.sqrt( x * x * 0.5041 + z * z ) + 0.09 * sin( x * 5 ) + 0.075 * wave;
				const shallow = 0.75 * ( 1 - smoothstep( coast, 1.5, 2.46 ) );
				const foam = 1 - smoothstep( Math.abs( coast - tide ), 0.018, 0.087 ) + 0.33 * smoothstep( wave, 1.64, 1.8 ) * ( 1 - far );

				const band = i / columns * 1.03 - 0.222 + wave * 0.028 + shimmer;
				const sun = ( 1 - smoothstep( Math.abs( band ), 0, 0.15 ) ) * strength;
				const reflection = smoothstep( sun, 0.12, 0.68 ) * smoothstep( wave, - 0.1, 0.65 );
				const r = lerp( lerp( 0.013 + light * 0.022, 0.51, far ), 0.036, shallow ) + 0.45 * foam;
				const g = lerp( lerp( 0.108 + light * 0.232, 0.205, far ), 0.5, shallow ) + 0.7 * foam;
				const b = lerp( lerp( 0.245 + light * 0.205, 0.39, far ), 0.59, shallow ) + 0.64 * foam;

				colors.setXYZ( k,
					lerp( lerp( r, 1, sun * 0.72 ) + 1.3 * reflection, 1, haze ),
					lerp( lerp( g, 0.37, sun * 0.72 ) + 0.72 * reflection, 0.5, haze ),
					lerp( lerp( b, 0.16, sun * 0.72 ) + 0.22 * reflection, 0.31, haze )
				);

			}

		}

		vertices.needsUpdate = colors.needsUpdate = true;

	}

	// A columnar basalt bluff and a broken ring of tide rocks.
	const island = group( scene, 0, 0, 0 );
	cylinder( island, 0x3f455a, 0, 0.34, 0, 1.86, 2.1, 0.92 ).scale.z = 0.71;
	for ( let i = 0; i < 28; i ++ ) {

		const a = tau * i / 28;
		const y = 0.69 + random() * 0.3;
		const column = cylinder( island, rockColors[ i % 5 ], 1.85 * cos( a ), y / 2 - 0.05, 1.19 * sin( a ), 0.28 + 0.11 * random(), 0.47, y, 6 );
		column.rotation.y = a;
		column.rotation.z = ( random() - 0.5 ) * 0.22;
		rock( island, i % 3 ? 0x518556 : 0x90ac4f, column.position.x, y - 0.06, column.position.z, 0.38, 0.11, 0.39 );

	}
	rock( island, 0x759d4d, 0, 0.76, 0, 2.34, 0.24, 1.5 ).rotation.y = 0;
	for ( let i = 0; i < 63; i ++ ) {

		const a = tau * random();
		const r = 1.49 + Math.pow( random(), 3 ) * ( cos( a ) > 0.6 ? 0.19 : 1.25 );
		const size = 0.09 + random() * 0.38;
		rock( scene, rockColors[ i % 5 ], 1.46 * r * cos( a ), - 0.05, r * sin( a ), size, size * ( 0.6 + random() ), size * 0.92 );

	}

	function pine( x, y, z, size ) {

		const tree = group( island, x, y, z );
		tree.scale.setScalar( size );
		cylinder( tree, 0x573f47, 0, 0.22, 0, 0.065, 0.08, 0.55, 7 );
		for ( let i = 0; i < 3; i ++ ) {

			cylinder( tree, [ 0x114f4e, 0x137266, 0x309272 ][ i ], 0, 0.45 + i * 0.23, 0, 0.015, 0.35 - i * 0.054, 0.59, 8 );

		}

	}
	for ( const pos of [[ - 1.98, 0.84, - 0.32, 0.65 ], [ - 1.69, 0.87, - 0.45, 1.13 ], [ - 1.82, 0.84, 0.12, 0.81 ], [ - 0.45, 0.92, - 0.84, 0.91 ], [ 1.34, 0.89, - 0.56, 1.12 ], [ 1.75, 0.85, 0.01, 0.78 ], [ 1.33, 0.86, 0.4, 0.51 ]] ) pine( ...pos );

	// The tower's continuous tiled surface uses a hand-painted canvas map.
	const stripes = paint( 512, 512, ctx => {

		ctx.fillStyle = '#fff6dc';
		ctx.fillRect( 0, 0, 512, 512 );
		for ( const y of [ 72, 270 ] ) {

			ctx.fillStyle = '#ef3034';
			ctx.fillRect( 0, y, 512, 91 );

		}
		ctx.fillStyle = '#77352b0f';
		for ( let i = 0; i < 850; i ++ ) ctx.fillRect( random() * 512, random() * 512, 5 + random() * 23, 4 );

	} );
	const tower = group( island, 0.46, 0.96, - 0.1 );
	cylinder( tower, navy, 0, 0.04, 0, 0.68, 0.72, 0.2 );
	cylinder( tower, new THREE.MeshStandardMaterial( { map: stripes } ), 0, 1.44, 0, 0.36, 0.61, 2.71, 40 );
	cylinder( tower, navy, 0, 2.8, 0, 0.58, 0.36, 0.21 );
	cylinder( tower, red, 0, 2.94, 0, 0.63, 0.63, 0.09 );
	cylinder( tower, ivory, 0, 2.99, 0, 0.59, 0.59, 0.04 );
	for ( let i = 0; i < 16; i ++ ) {

		const a = tau * i / 16;
		cylinder( tower, navy, 0.569 * cos( a ), 3.135, 0.569 * sin( a ), 0.013, 0.013, 0.29, 6 );
		if ( i % 2 === 0 ) cylinder( tower, navy, 0.327 * cos( a ), 3.27, 0.327 * sin( a ), 0.022, 0.022, 0.55, 8 );

	}
	mesh( tower, new THREE.TorusGeometry( 0.57, 0.021, 6, 40 ), navy, 0, 3.28, 0 ).rotation.x = Math.PI / 2;
	cylinder( tower, navy, 0, 3.54, 0, 0.46, 0.46, 0.07 );
	cylinder( tower, red, 0, 3.72, 0, 0.055, 0.45, 0.32, 16 );
	cylinder( tower, brass, 0, 3.97, 0, 0.019, 0.026, 0.25, 8 );
	mesh( tower, new THREE.SphereGeometry( 0.055 ), brass, 0, 4.09, 0 );
	cylinder( tower, white, 0, 3.26, 0, 0.18, 0.18, 0.47 );
	place( tower, new THREE.PointLight( 0xffaf39, 1.9, 2.5 ), 0, 3.23, 0 );
	for ( let i = 0; i < 2; i ++ ) {

		const y = 1.14 + i * 1.04, z = 0.53 - 0.1 * i;
		box( tower, navy, 0, y, z, 0.19, 0.32, 0.06 );
		box( tower, gold, 0, y, z + 0.034, 0.11, 0.22, 0.01 );
		box( tower, navy, 0, y, z + 0.041, 0.13, 0.022, 0.01 );

	}
	box( tower, navy, 0, 0.42, 0.586, 0.36, 0.65, 0.09 );
	box( tower, 0x117477, 0, 0.41, 0.64, 0.275, 0.56, 0.03 );
	box( tower, gold, 0, 0.55, 0.665, 0.15, 0.14, 0.03 );
	for ( let i = 0; i < 3; i ++ ) box( tower, 0xba9981, 0, 0.115 - i * 0.055, 0.72 + i * 0.13, 0.48, 0.09, 0.16 );

	const halo = paint( 256, 256, ctx => {

		const g = ctx.createRadialGradient( 128, 128, 0, 128, 128, 128 );
		g.addColorStop( 0, '#fffadd' );
		g.addColorStop( 0.25, '#ffc14980' );
		g.addColorStop( 1, '#ff950000' );
		ctx.fillStyle = g;
		ctx.fillRect( 0, 0, 256, 256 );

	} );
	const flare = place( tower, new THREE.Sprite( new THREE.SpriteMaterial( { map: halo, blending: THREE.AdditiveBlending, depthWrite: false } ) ), 0, 3.25, 0.34 );
	flare.scale.setScalar( 1.76 );
	const lamp = group( tower, 0, 3.26, 0 );
	lamp.name = 'Beam';
	const cone = new THREE.CylinderGeometry( 0.08, 1.15, 6.6, 32, 1, true ).translate( 0, - 3.3, 0 ).rotateZ( Math.PI / 2 );
	const falloff = paint( 8, 128, ctx => {

		for ( let y = 0; y < 128; y ++ ) {

			ctx.globalAlpha = 0.32 * ( 1 - y / 127 ) ** 2;
			ctx.fillStyle = '#ffde85';
			ctx.fillRect( 0, y, 8, 1 );

		}

	} );
	const beam = new THREE.MeshBasicMaterial( {
		map: falloff,
		transparent: true,
		depthWrite: false,
		blending: THREE.AdditiveBlending,
		side: THREE.DoubleSide,
		forceSinglePass: true
	} );
	mesh( lamp, cone, beam, 0, 0, 0 ).castShadow = false;

	// A red-roofed cottage with cross-barred windows.
	const cottage = group( island, - 0.93, 0.92, 0.21 );
	cottage.rotation.y = - 0.25;
	box( cottage, 0xffbd69, 0, 0.34, 0, 1.08, 0.72, 0.84 );
	const gable = box( cottage, 0xffbd69, 0, 0.69, 0, 1.08, 0.6, 0.6 );
	gable.rotation.x = Math.PI / 4;
	for ( const side of [ - 1, 1 ] ) {

		box( cottage, red, 0, 0.86, 0.25 * side, 1.27, 0.1, 0.73 ).rotation.x = side * Math.PI / 4;
		for ( let i = 0; i < 10; i ++ ) box( cottage, 0xac2631, - 0.56 + i * 0.124, 0.91, 0.28 * side, 0.018, 0.025, 0.72 ).rotation.x = side * Math.PI / 4;
		const x = side * 0.32;
		box( cottage, navy, x, 0.42, 0.427, 0.26, 0.28, 0.04 );
		box( cottage, gold, x, 0.42, 0.45, 0.203, 0.22, 0.02 );
		box( cottage, navy, x, 0.42, 0.47, 0.021, 0.235, 0.02 );
		box( cottage, navy, x, 0.42, 0.47, 0.22, 0.021, 0.02 );

	}
	box( cottage, navy, 0, 0.29, 0.44, 0.23, 0.56, 0.06 );
	box( cottage, 0x834454, - 0.35, 1.08, - 0.15, 0.17, 0.55, 0.17 );
	box( cottage, ivory, - 0.35, 1.36, - 0.15, 0.22, 0.1, 0.22 );

	const meadow = new THREE.InstancedMesh( new THREE.IcosahedronGeometry( 0.034 ), new THREE.MeshStandardMaterial( { flatShading: true } ), 170 );
	const matrix = new THREE.Matrix4(), color = new THREE.Color();
	for ( let i = 0; i < meadow.count; i ++ ) {

		const angle = tau * random(), radius = 0.65 + 0.35 * random();
		matrix.makeTranslation( radius * 2.07 * cos( angle ), 0.98 - 0.087 * radius + 0.067 * random(), radius * 1.32 * sin( angle ) );
		meadow.setMatrixAt( i, matrix );
		meadow.setColorAt( i, color.setHex( [ 0xffc54e, 0xff6742, 0xfff8af, 0x96be2a ][ i % 4 ] ) );

	}
	island.add( meadow );

	const boat = group( scene, 3.5, 0.08, 0.79 );
	boat.rotation.y = - 0.46;
	cylinder( boat, 0x9c2833, 0, 0.015, 0, 0.32, 0.19, 0.22, 10 ).scale.set( 1.82, 1, 0.83 );
	cylinder( boat, ivory, 0, 0.14, 0, 0.33, 0.32, 0.08, 10 ).scale.set( 1.82, 1, 0.83 );
	cylinder( boat, navy, 0, 0.8, 0, 0.017, 0.017, 1.36, 6 );
	const sail = ( coords, material ) => {

		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( coords, 3 ) );
		geometry.computeVertexNormals();
		const m = mesh( boat, geometry, new THREE.MeshStandardMaterial( { color: material, side: THREE.DoubleSide } ), 0, 0, 0 );
		return m;

	};
	sail( [ - 0.04, 1.34, 0, - 0.51, 0.31, 0, - 0.04, 0.27, 0 ], ivory );
	sail( [ 0.045, 1.19, 0, 0.045, 0.29, 0, 0.45, 0.37, 0 ], 0xfaa84d );
	sail( [ 0, 1.52, 0, 0, 1.36, 0, - 0.27, 1.48, 0 ], 0xff3345 );

	const animation = new THREE.AnimationClip( 'Beacon', duration, [
		new THREE.NumberKeyframeTrack( 'Beam.rotation[y]', [ 0, duration ], [ 0, tau ] )
	] );

	function update( time, fixed = false ) {

		const a = time * tau / duration;
		const yaw = 0.22 + ( fixed ? 0 : 0.26 * sin( a ) );
		camera.position.set( orbit * sin( yaw ), eye, orbit * cos( yaw ) );
		camera.lookAt( 0, target, 0 );
		waves( yaw, a );
		boat.rotation.z = 0.085 * sin( a * 2 );
		boat.rotation.x = 0.07 * cos( a * 3 );
		boat.position.y = 0.08 + 0.05 * sin( 3 * a );
		boat.position.x = 3.57 + 0.18 * cos( a );

	}

	update( 0 );
	return { scene, camera, duration, animation, update };

}
