import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { draco } from 'embedded-decoders';

// GLTFLoader decodes the JSON in both .glb and .gltf before requesting resources.
// Only the loader itself may create blob URLs (for images stored in buffer views).
async function readGLTF(file) {
	const external = () => new Error('Use a self-contained GLB or a glTF with embedded buffers and textures.');
	const manager = new THREE.LoadingManager();
	manager.setURLModifier(url => {
		if (!/^(?:data|blob):/i.test(url)) throw external();
		return url;
	});
	const loader = new GLTFLoader(manager);
	loader.register(({ json }) => {
		for (const list of [json.buffers, json.images]) {
			for (const { uri } of list ?? []) {
				if (uri !== undefined && (typeof uri !== 'string' || !/^data:/i.test(uri))) throw external();
			}
		}
		return { name: 'EmbeddedResourcesOnly' };
	});

	const bytes = await file.arrayBuffer();
	if (bytes.byteLength < 4) throw new Error('The model file is empty or incomplete.');
	const header = new DataView(bytes);
	if (header.getUint32(0, true) === 0x46546c67 &&
		(bytes.byteLength < 20 || header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== bytes.byteLength)) {
		throw new Error('Expected a complete glTF 2.0 binary file.');
	}
	const decoder = new DRACOLoader(manager).setDecoderPath(draco);
	loader.setDRACOLoader(decoder).setMeshoptDecoder(MeshoptDecoder);
	try {
		return await loader.parseAsync(bytes, '');
	} finally {
		decoder.dispose();
	}
}

// Linear HDR studio panorama. The renderer prefilters it for rough and metallic surfaces.
function studioEnvironment() {
	const width = 256, height = 128;
	const data = new Uint16Array(width * height * 4);
	const half = THREE.DataUtils.toHalfFloat;
	let index = 0;
	for (let row = 0; row < height; row++) {
		const v = (row + 0.5) / height;
		const wall = 0.12 + 0.32 * v + 0.4 * Math.exp(-((v - 0.53) ** 2) * 260);
		for (let col = 0; col < width; col++) {
			const u = (col + 0.5) / width;
			// A wide key softbox, a cool strip light and a ceiling panel.
			const key = u > 0.8 && u < 0.94 && v > 0.54 && v < 0.79 ? 4.8 : 0;
			const edge = u > 0.31 && u < 0.36 && v > 0.43 && v < 0.73 ? 6 : 0;
			const fill = wall + (v > 0.91 ? 2 : 0);
			data[index++] = half(fill + key + 0.8 * edge);
			data[index++] = half(fill + 0.94 * key + 0.9 * edge);
			data[index++] = half(fill + 0.87 * key + edge);
			data[index++] = half(1);
		}
	}
	const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
	map.mapping = THREE.EquirectangularReflectionMapping;
	map.magFilter = map.minFilter = THREE.LinearFilter;
	map.needsUpdate = true;
	return map;
}

function addStudio(scene, bounds, center, size, radius) {
	scene.environment = studioEnvironment();
	scene.environmentIntensity = 0.8;

	const sun = new THREE.DirectionalLight(0xfff2df, 2.15);
	sun.target.position.copy(center);
	sun.position.set(-2.8, 4, 2.4).multiplyScalar(radius).add(center);
	sun.castShadow = true;
	sun.shadow.mapSize.set(1024, 1024);
	sun.shadow.normalBias = radius * 0.002;
	sun.shadow.bias = -0.00015;
	sun.shadow.radius = 3;
	const span = radius * 1.65;
	Object.assign(sun.shadow.camera, {
		left: -span, right: span, top: span, bottom: -span, near: 0.1 * radius, far: 10 * radius
	});
	sun.shadow.camera.updateProjectionMatrix();
	const rim = new THREE.DirectionalLight(0xbcdcff, 1.35);
	rim.position.set(2, 1.7, -3).multiplyScalar(radius).add(center);
	rim.target = sun.target;
	scene.add(sun, sun.target, rim);

	// Preserve the caller's choice of a solid or transparent background.
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(8 * radius, 8 * radius),
		new THREE.ShadowMaterial({ opacity: 0.31, depthWrite: false }));
	floor.rotation.x = -Math.PI / 2;
	floor.position.set(center.x, bounds.min.y - radius * 0.001, center.z);
	floor.receiveShadow = true;
	scene.add(floor);

	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 128;
	const ctx = canvas.getContext('2d');
	const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
	gradient.addColorStop(0, 'rgba(0,0,0,0.32)');
	gradient.addColorStop(0.55, 'rgba(0,0,0,0.13)');
	gradient.addColorStop(1, 'rgba(0,0,0,0)');
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, 128, 128);
	const contact = new THREE.Mesh(
		new THREE.PlaneGeometry(Math.max(size.x * 1.65, radius * 0.55), Math.max(size.z * 1.65, radius * 0.55)),
		new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
	);
	contact.rotation.x = floor.rotation.x;
	contact.position.copy(floor.position);
	scene.add(contact);
}

function disposeResources(roots) {
	const resources = new Set();
	const images = new Set();
	for (const root of roots) {
		root.traverse(object => {
			if (object.geometry) resources.add(object.geometry);
			if (object.skeleton) resources.add(object.skeleton);
			if (object.isInstancedMesh || object.isLight || object.isScene) resources.add(object);
			if (!object.material) return;
			for (const material of [object.material].flat()) {
				if (resources.has(material)) continue;
				resources.add(material);
				for (const value of Object.values(material)) {
					if (!value?.isTexture) continue;
					resources.add(value);
					if (value.image?.close) images.add(value.image);
				}
			}
		});
	}
	for (const resource of resources) resource.dispose?.();
	for (const image of images) image.close();
}

export async function loadModel(file) {
	const gltf = await readGLTF(file);
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera(32, 1.6);
	const dispose = () => {
		scene.environment?.dispose();
		disposeResources([scene, ...gltf.scenes]);
		scene.clear();
	};
	const model = gltf.scene;
	if (model) scene.add(model);
	const bounds = new THREE.Box3().setFromObject(scene, true);
	const center = bounds.getCenter(new THREE.Vector3());
	const size = bounds.getSize(new THREE.Vector3());
	const radius = size.length() / 2;
	if (!Number.isFinite(radius) || radius <= 0) {
		dispose();
		throw new Error('This model has no geometry with measurable bounds in its default scene.');
	}
	model.traverse(node => {
		if (node.isMesh) node.castShadow = node.receiveShadow = true;
	});
	addStudio(scene, bounds, center, size, radius);

	// Orbit the camera around a fixed envelope. Leave the imported node hierarchy
	// and bind poses intact so animation tracks can be mixed directly on scene.
	const horizontal = Math.hypot(size.x, size.z) / 2;
	const vertical = size.y / 2;
	function update(time = 0, duration = 0, orbit = false, azimuth = 0.4, elevation = 0.24, zoom = 1) {
		const angle = azimuth + (orbit && duration > 0 ? 2 * Math.PI * time / duration : 0);
		const tilt = THREE.MathUtils.clamp(elevation, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
		const c = Math.cos(tilt), s = Math.abs(Math.sin(tilt));
		const tangent = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.82;
		const distance = Math.max(
			horizontal * Math.hypot(c, 1 / (camera.aspect * tangent)) + vertical * s,
			horizontal * c + vertical * s + (vertical * c + horizontal * s) / tangent
		);
		camera.position.setFromSphericalCoords(distance, Math.PI / 2 - tilt, angle).add(center);
		camera.lookAt(center);
		camera.near = radius * 0.01;
		camera.far = distance + radius * 10;
		camera.zoom = THREE.MathUtils.clamp(zoom, 0.6, 2.2);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld();
	}
	update();
	return { scene, camera, clips: gltf.animations, update, dispose };
}
