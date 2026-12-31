import * as THREE from 'three';

const tau = Math.PI * 2;
const { sin, cos } = Math;
const duration = 4;
const width = 5.42, height = 2.66;

// An original two-ink seascape printed on ivory twill.
function fabric() {
	const canvas = document.createElement('canvas');
	canvas.width = 2048;
	canvas.height = 1024;
	const ctx = canvas.getContext('2d');
	const navy = '#092854', ivory = '#fff2cc', flame = '#ff4b10';
	ctx.fillStyle = ivory;
	ctx.fillRect(0, 0, 2048, 1024);
	ctx.fillStyle = flame;
	ctx.beginPath();
	ctx.arc(1310, 490, 375, 0, tau);
	ctx.fill();

	function swell(y) {
		ctx.beginPath();
		ctx.moveTo(0, y + 45);
		ctx.bezierCurveTo(485, y + 265, 587, y - 232, 1120, y - 23);
		ctx.bezierCurveTo(1575, y + 158, 1740, y - 145, 2048, y - 139);
		ctx.lineTo(2048, 1024);
		ctx.lineTo(0, 1024);
		ctx.fill();
	}
	for (let i = 0; i < 7; i++) {
		ctx.fillStyle = i % 2 ? ivory : navy;
		swell(581 + Math.floor(i / 2) * 102 + (i % 2) * 60);
	}
	function star(x, y, size, color) {
		ctx.fillStyle = color;
		ctx.beginPath();
		for (let i = 0; i < 16; i++) {
			const r = size * (i % 2 ? 0.21 : i % 4 ? 0.53 : 1);
			ctx.lineTo(x + r * cos(tau * i / 16), y + r * sin(tau * i / 16));
		}
		ctx.fill();
	}
	star(484, 311, 185, navy);
	star(733, 189, 66, flame);
	star(240, 430, 44, flame);

	// Reinforced hoist, folded hems and offset twin rows of stitches.
	ctx.fillStyle = '#e2ceb1';
	ctx.fillRect(0, 0, 82, 1024);
	ctx.lineWidth = 18;
	ctx.strokeStyle = '#59382522';
	ctx.strokeRect(8, 8, 2032, 1008);
	ctx.strokeStyle = '#422a2380';
	ctx.lineWidth = 2;
	ctx.setLineDash([10, 5]);
	for (const inset of [17, 26]) {
		ctx.strokeRect(81 + inset - 17, inset, 2048 - 81 - inset * 2 + 17, 1024 - inset * 2);
	}

	const pixels = ctx.getImageData(0, 0, 2048, 1024);
	let seed = 55;
	for (let y = 0, i = 0; y < 1024; y++) {
		for (let x = 0; x < 2048; x++, i += 4) {
			seed = seed * 16807 % 2147483647;
			const thread = sin((x + (y >> 2)) * Math.PI / 2) * 0.04 + sin(y * Math.PI / 2) * 0.045;
			const grain = 0.96 + thread + (seed / 2147483647 - 0.5) * 0.16;
			for (let c = 0; c < 3; c++) pixels.data[i + c] *= grain;
		}
	}
	ctx.putImageData(pixels, 0, 0);
	const print = new THREE.CanvasTexture(canvas);
	print.colorSpace = THREE.SRGBColorSpace;
	print.anisotropy = 4;

	const fibers = new Uint8Array(64 * 64);
	for (let y = 0; y < 64; y++) {
		for (let x = 0; x < 64; x++) {
			const warp = ((x >> 3) + (y >> 3)) % 2;
			fibers[y * 64 + x] = 128 + 96 * sin(tau * (warp ? y : x) / 8) + 30 * cos(tau * (warp ? x : y) / 8);
		}
	}
	const bump = new THREE.DataTexture(fibers, 64, 64, THREE.RedFormat);
	bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
	bump.repeat.set(34, 17);
	bump.generateMipmaps = true;
	bump.minFilter = THREE.LinearMipmapLinearFilter;
	bump.magFilter = THREE.LinearFilter;
	bump.needsUpdate = true;
	return new THREE.MeshPhysicalMaterial({
		map: print, bumpMap: bump, bumpScale: 0.0028, roughness: 0.89,
		sheen: 0.17, sheenColor: 0xffd8b0, sheenRoughness: 0.8, side: THREE.DoubleSide
	});
}

function sail() {
	// A 25 × 7 lattice of independent joints. Blend adjacent joints on both
	// axes so the trailing edge can twist independently of the upper hem.
	const cols = 24, rows = 6;
	const geometry = new THREE.PlaneGeometry(width, height, cols * 4, rows * 5);
	geometry.translate(width / 2, 0, 0);
	const uv = geometry.attributes.uv;
	const indices = [], weights = [];
	for (let i = 0; i < uv.count; i++) {
		const x = uv.getX(i) * cols, y = uv.getY(i) * rows;
		const j = Math.min(cols - 1, Math.floor(x)), k = Math.min(rows - 1, Math.floor(y));
		const u = x - j, v = y - k;
		const start = k * (cols + 1) + j;
		indices.push(start, start + 1, start + cols + 1, start + cols + 2);
		weights.push((1-u)*(1-v), u*(1-v), (1-u)*v, u*v);
	}
	geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
	geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));

	const flag = new THREE.SkinnedMesh(geometry, fabric());
	flag.castShadow = flag.receiveShadow = true;
	flag.frustumCulled = false;
	const bones = [], frames = [];
	for (let j = 0; j <= rows; j++) {
		for (let i = 0; i <= cols; i++) {
			const joint = new THREE.Bone();
			joint.name = 'Sail_' + i + '_' + j;
			joint.position.set(width * i / cols, height * (j / rows - 0.5), 0);
			bones.push(joint);
			flag.add(joint);
			frames.push({ positions: [], rotations: [], p: joint.position.clone() });
		}
	}
	flag.bind(new THREE.Skeleton(bones));

	const times = [];
	const at = (x, y) => frames[y * (cols + 1) + x].p;
	const dx = new THREE.Vector3(), dy = new THREE.Vector3(), dz = new THREE.Vector3();
	const basis = new THREE.Matrix4(), q = new THREE.Quaternion();
	for (let n = 0; n <= 64; n++) {
		const phase = tau * n / 64;
		times.push(duration * n / 64);
		for (let j = 0; j <= rows; j++) {
			const v = j / rows - 0.5;
			for (let i = 0; i <= cols; i++) {
				const u = i / cols;
				const wave = tau * 1.39 * u - 2 * phase + v * 1.52;
				const gust = tau * 2.96 * u - 3 * phase - v * 2.4;
				const z = (1 - Math.exp(-6 * u)) * (
					(0.2 + u * 0.13) * sin(wave + 0.5 * sin(phase + u * 4 + v)) +
					0.075 * sin(gust) + 0.032 * sin(2 * gust + phase + v * 3)
				);
				const y = height * v - 0.18 * sin(Math.PI * u) - u * 0.04 +
					u * (0.145 * cos(wave - 0.5 * v) + 0.05 * sin(gust + v * 1.7));
				// Shorten the horizontal projection as fabric folds toward the viewer.
				const previous = i > 0 ? at(i - 1, j) : null;
				const x = previous ? previous.x + Math.sqrt(Math.max(0.012, (width / cols) ** 2 - (z - previous.z) ** 2 - (y - previous.y) ** 2)) : 0;
				at(i, j).set(x, y, z);
			}
		}
		for (let j = 0; j <= rows; j++) {
			for (let i = 0; i <= cols; i++) {
				const frame = frames[j * (cols + 1) + i];
				dx.subVectors(at(Math.min(i + 1, cols), j), at(Math.max(i - 1, 0), j)).normalize();
				dy.subVectors(at(i, Math.min(j + 1, rows)), at(i, Math.max(j - 1, 0)));
				dz.crossVectors(dx, dy).normalize();
				dy.crossVectors(dz, dx);
				q.setFromRotationMatrix(basis.makeBasis(dx, dy, dz));
				frame.positions.push(...frame.p.toArray());
				frame.rotations.push(...q.toArray());
			}
		}
	}
	const tracks = bones.flatMap((bone, i) => [
		new THREE.VectorKeyframeTrack(bone.name + '.position', times, frames[i].positions),
		new THREE.QuaternionKeyframeTrack(bone.name + '.quaternion', times, frames[i].rotations)
	]);
	return { flag, animation: new THREE.AnimationClip('Trade winds', duration, tracks) };
}

function studio() {
	const surface = document.createElement('canvas');
	surface.width = 256;
	surface.height = 128;
	const ctx = surface.getContext('2d');
	ctx.fillStyle = '#39425a';
	ctx.fillRect(0, 0, 256, 128);
	ctx.fillStyle = '#bbbdcd';
	ctx.fillRect(0, 0, 256, 72);
	ctx.fillStyle = '#fff4dc';
	for (const x of [15, 81, 118, 209]) ctx.fillRect(x, 16, 20, 75);
	const env = new THREE.CanvasTexture(surface);
	env.colorSpace = THREE.SRGBColorSpace;
	env.mapping = THREE.EquirectangularReflectionMapping;
	return env;
}

export function createFlag(renderer) {
	const scene = new THREE.Scene();
	scene.environment = studio();
	scene.environmentIntensity = 0.64;
	const camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 40);
	const { flag, animation } = sail();
	flag.position.set(-2.42, 2.44, 0);
	scene.add(flag);

	const navy = new THREE.MeshStandardMaterial({ color: 0x122746, metalness: 0.5, roughness: 0.28 });
	const brass = new THREE.MeshStandardMaterial({ color: 0xe5a24e, metalness: 0.83, roughness: 0.25 });
	const orange = new THREE.MeshStandardMaterial({ color: 0xf24a19, roughness: 0.57 });
	const x = -2.54;
	function add(geo, mat, px, py, pz = 0) {
		const mesh = new THREE.Mesh(geo, mat);
		mesh.castShadow = mesh.receiveShadow = true;
		mesh.position.set(px, py, pz);
		scene.add(mesh);
		return mesh;
	}
	function lathe(points, material) {
		return add(new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r, y)), 64), material, x, 0);
	}
	lathe([[0,0],[0.43,0],[0.45,0.035],[0.45,0.095],[0.431,0.118],[0.27,0.136],[0.215,0.155],[0.16,0.21],[0.127,0.338],[0,0.338]], navy);
	lathe([[0.45,0.044],[0.451,0.047],[0.451,0.06],[0.45,0.063]], brass);
	lathe([[0.137,0.3],[0.137,0.355],[0.13,0.37],[0.059,0.37],[0.056,0.42]], brass);
	lathe([[0.061,0.36],[0.046,3.94],[0,3.94]], navy);
	lathe([[0.064,0.42],[0.064,0.49],[0.06,0.49]], orange);
	lathe([[0.041,3.86],[0.082,3.877],[0.082,3.934],[0.054,3.95],[0.055,3.995]], brass);
	add(new THREE.SphereGeometry(0.122, 32, 16), brass, x, 4.06);
	for (const y of [1.19, 2.44, 3.69]) {
		add(new THREE.CylinderGeometry(0.072,0.072,0.085,32), brass, x, y);
		add(new THREE.CylinderGeometry(0.016,0.016,0.21,12), brass, x + 0.105, y).rotation.z = Math.PI / 2;
		add(new THREE.TorusGeometry(0.039,0.012,12,28), brass, x + 0.196, y, 0.015);
	}

	const material = new THREE.MeshStandardMaterial({ color: 0xc3d5e0, roughness: 0.97 });
	const path = [ [10, 0], [0, 0] ];
	for (let i = 0; i <= 20; i++) {
		const a = i * Math.PI / 40;
		path.push([-0.6 - 1.4 * sin(a), 1.4 - 1.4 * cos(a)]);
	}
	path.push([-2, 12]);
	const vertices = [], triangles = [];
	for (const [z, y] of path) {
		const n = vertices.length / 3;
		if (n) triangles.push(n-2,n-1,n,n,n-1,n+1);
		vertices.push(-18,y,z,18,y,z);
	}
	const backdrop = new THREE.BufferGeometry();
	backdrop.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
	backdrop.setIndex(triangles);
	backdrop.computeVertexNormals();
	add(backdrop, material, 0, 0).castShadow = false;

	const key = new THREE.DirectionalLight(0xffe8ce, 3.6);
	key.castShadow = true;
	key.target.position.set(0, 1.8, 0);
	key.shadow.mapSize.set(1024, 1024);
	key.shadow.normalBias = 0.009;
	key.shadow.bias = -0.00015;
	key.shadow.radius = 4;
	Object.assign(key.shadow.camera, { left:-4.9, right:4.9, top:4.9, bottom:-4.9, near:0.15, far:24 });
	key.shadow.camera.updateProjectionMatrix();
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	const rim = new THREE.DirectionalLight(0xc1e6ff, 1.7);
	rim.position.set(3, 4, -6);
	scene.add(key, key.target, rim, new THREE.HemisphereLight(0xfffbeb, 0xacc5ee, 0.67));
	function update(time, fixed = false) {
		const phase = tau * time / duration;
		key.position.set(-4.8 + 0.7 * cos(phase), 7.2 + 0.55 * sin(phase), 4.8 + 0.7 * sin(phase));
		camera.position.set(1.85 + 0.37 * sin(fixed ? 0 : phase), 3.32 + 0.17 * cos(fixed ? 0 : phase), 8.9);
		camera.lookAt(-0.08, 2.01, 0);
	}
	update(0);
	return { scene, camera, animation, duration, update };
}
