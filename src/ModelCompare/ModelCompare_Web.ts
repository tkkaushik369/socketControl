import * as THREE from "three";
import * as CANNON from "cannon-es";
import * as _ from "lodash";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CannonDebugRenderer } from "../worldclient/ts/Utils/CannonDebugRenderer";
import { GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Utility } from "../world/ts/Core/Utility";
import { BoxCollider } from "../world/ts/Physics/Colliders/BoxCollider";
import { SphereCollider } from "../world/ts/Physics/Colliders/SphereCollider";
import { CylinderCollider } from "../world/ts/Physics/Colliders/CylinderCollider";
import { TrimeshCollider } from "../world/ts/Physics/Colliders/TrimeshCollider";
import { HeightMapCollider } from "../world/ts/Physics/Colliders/HeightMapCollider";
import { CollisionGroups } from "../world/ts/Enums/CollisionGroups";

type LR = "L" | "R";

enum LINKTYPE {
	BLOCKED = -1,
	UNAVAILABLE = 0,
	AVAILABLE = 1,
}

async function checkLink(url: string): Promise<LINKTYPE> {
	try {
		const response = await fetch(url, {
			method: "HEAD",
		});

		if (response.ok) {
			console.log("Link is available");
			return LINKTYPE.AVAILABLE;
		} else {
			console.log("Link is not available:", response.status);
			return LINKTYPE.UNAVAILABLE;
		}
	} catch (error) {
		console.log("Link is unavailable or blocked");
		return LINKTYPE.BLOCKED;
	}
}

export default class ModelCompareWeb {
	private path_input: HTMLInputElement;
	private container: HTMLDivElement;

	private camera: THREE.PerspectiveCamera;
	private renderer: THREE.WebGLRenderer;
	private controls: OrbitControls;

	private sceneL: THREE.Scene;
	private sceneR: THREE.Scene;

	private worldL: CANNON.World;
	private worldR: CANNON.World;

	private sceneLObjects: THREE.Object3D[];
	private sceneRObjects: THREE.Object3D[];

	private worldLObjects: CANNON.Body[];
	private worldRObjects: CANNON.Body[];

	public cannonDebugRendererL: CannonDebugRenderer;
	public cannonDebugRendererR: CannonDebugRenderer;

	private sliderPos = window.innerWidth / 2;

	constructor(json: any) {
		// bind functions
		this.initMeshes = this.initMeshes.bind(this);
		this.initSlider = this.initSlider.bind(this);
		this.onWindowResize = this.onWindowResize.bind(this);
		this.onKeyUp = this.onKeyUp.bind(this);
		this.loadModel = this.loadModel.bind(this);
		this.addSceneObject = this.addSceneObject.bind(this);
		this.removeSceneObject = this.removeSceneObject.bind(this);
		this.addWorldObject = this.addWorldObject.bind(this);
		this.removeWorldObject = this.removeWorldObject.bind(this);
		this.clearScene = this.clearScene.bind(this);
		this.animate = this.animate.bind(this);

		// init
		console.log(json);
		this.sceneLObjects = [];
		this.sceneRObjects = [];

		this.worldLObjects = [];
		this.worldRObjects = [];

		this.container = document.getElementById("container") as HTMLDivElement;
		this.path_input = document.getElementById(
			"path-input",
		) as HTMLInputElement;

		this.renderer = new THREE.WebGLRenderer({ antialias: true });
		this.renderer.setPixelRatio(window.devicePixelRatio);
		this.renderer.setSize(
			this.container.clientWidth,
			this.container.clientHeight,
		);
		this.renderer.setScissorTest(true);
		this.container.appendChild(this.renderer.domElement);

		// Scene
		this.sceneL = new THREE.Scene();
		this.sceneL.background = new THREE.Color(0xbcd48f);

		this.sceneR = new THREE.Scene();
		this.sceneR.background = new THREE.Color(0x8fbcd4);

		// World
		this.worldL = new CANNON.World();
		this.worldL.gravity.set(0, -9.81, 0);
		this.worldL.broadphase = new CANNON.SAPBroadphase(this.worldL);

		this.worldR = new CANNON.World();
		this.worldR.gravity.set(0, -9.81, 0);
		this.worldR.broadphase = new CANNON.SAPBroadphase(this.worldR);

		// Debug World
		this.cannonDebugRendererL = new CannonDebugRenderer(
			this.sceneL,
			this.worldL,
			{},
		);
		this.cannonDebugRendererR = new CannonDebugRenderer(
			this.sceneR,
			this.worldR,
			{},
		);

		this.camera = new THREE.PerspectiveCamera(
			35,
			window.innerWidth / window.innerHeight,
			0.1,
			100,
		);
		this.camera.position.z = 6;

		this.controls = new OrbitControls(this.camera, this.container);

		const light = new THREE.HemisphereLight(0xffffff, 0x444444, 3);
		light.position.set(-2, 2, 2);
		this.sceneL.add(light.clone());
		this.sceneR.add(light.clone());

		this.initMeshes();
		this.initSlider();

		this.renderer.setAnimationLoop(this.animate);
		window.addEventListener("resize", this.onWindowResize);
		this.path_input.addEventListener("keyup", this.onKeyUp);
	}

	private initMeshes() {
		const geometry = new THREE.IcosahedronGeometry(1, 3);

		const sphereL = new CANNON.Sphere(2);
		const sphereBodyL = new CANNON.Body();
		sphereBodyL.addShape(sphereL);

		const sphereR = new CANNON.Sphere(1);
		const sphereBodyR = new CANNON.Body();
		sphereBodyR.addShape(sphereR);

		const meshL = new THREE.Mesh(
			geometry,
			new THREE.MeshStandardMaterial(),
		);
		this.addSceneObject(this.sceneL, this.sceneLObjects, meshL);
		this.addWorldObject(this.worldL, this.worldLObjects, sphereBodyL);

		const meshR = new THREE.Mesh(
			geometry,
			new THREE.MeshStandardMaterial({ wireframe: true }),
		);
		this.addSceneObject(this.sceneR, this.sceneRObjects, meshR);
		this.addWorldObject(this.worldR, this.worldRObjects, sphereBodyR);
	}

	private initSlider() {
		const slider = document.querySelector(".slider") as HTMLDivElement;
		const self = this;

		function onPointerDown() {
			self.controls.enabled = false;

			window.addEventListener("pointermove", onPointerMove);
			window.addEventListener("pointerup", onPointerUp);
		}

		function onPointerUp() {
			self.controls.enabled = true;

			window.removeEventListener("pointermove", onPointerMove);
			window.removeEventListener("pointerup", onPointerUp);
		}

		function onPointerMove(e: MouseEvent) {
			self.sliderPos = Math.max(0, Math.min(window.innerWidth, e.pageX));

			slider.style.left = self.sliderPos - slider.offsetWidth / 2 + "px";
		}

		slider.style.touchAction = "none"; // disable touch scroll
		slider.addEventListener("pointerdown", onPointerDown);
	}

	private onWindowResize() {
		let width = this.container.clientWidth;
		let height = this.container.clientHeight;

		this.camera.aspect = width / height;
		this.camera.updateProjectionMatrix();

		this.renderer.setSize(width, height);
	}

	private async onKeyUp(ev: KeyboardEvent) {
		if (ev.key != "Enter") return;
		const value = this.path_input.value;

		if (value.endsWith(".glb")) {
			if ((await checkLink(value)) === LINKTYPE.AVAILABLE) {
				this.loadModel(value);
			}
		}
	}

	private loadModel(model_path: string) {
		console.log(`Loading Model: ${model_path}`);
		this.clearScene();

		const read_model = (gltf: GLTF, lr: LR) => {
			gltf.scene.traverse((child: any) => {
				// base
				if (child.hasOwnProperty("userData")) {
					if (child.type === "Mesh") {
						Utility.setupMeshProperties(child, true);
					}

					if (child.userData.hasOwnProperty("data")) {
						if (child.userData.data === "physics") {
							let optimize = null;
							if (child.userData.hasOwnProperty("optimize")) {
								optimize = child.userData.optimize;
							}
							if (child.userData.hasOwnProperty("type")) {
								child.visible = false;
								if (child.userData.type === "box") {
									let mass = 0;
									if (child.userData.hasOwnProperty("mass")) {
										mass = child.userData.mass;
									}
									let phys = new BoxCollider({
										size: new THREE.Vector3(
											child.scale.x,
											child.scale.y,
											child.scale.z,
										),
										mass: mass,
									});
									const position: THREE.Vector3 =
										child.position.clone();
									const rotation: THREE.Euler =
										child.rotation.clone();
									position.x += gltf.scene.position.x;
									position.y += gltf.scene.position.y;
									position.z += gltf.scene.position.z;
									rotation.x += gltf.scene.rotation.x;
									rotation.y += gltf.scene.rotation.y;
									rotation.z += gltf.scene.rotation.z;
									const quaternion =
										new THREE.Quaternion().setFromEuler(
											rotation,
										);
									phys.body.position.copy(
										Utility.cannonVector(position),
									);
									phys.body.quaternion.copy(
										Utility.cannonQuat(quaternion),
									);
									phys.body.updateAABB();

									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask =
											~CollisionGroups.TrimeshColliders;
										// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
										// shape.collisionFilterGroup = CollisionGroups.Default
									});
									if (lr == "L")
										this.addWorldObject(
											this.worldL,
											this.worldLObjects,
											phys.body,
										);
									if (lr == "R")
										this.addWorldObject(
											this.worldR,
											this.worldRObjects,
											phys.body,
										);

									/* if (
										optimize !== null &&
										optimize === "chunk"
									) {
										const x = Math.round(
											phys.body.position.x /
												this.terrain.CHUNK_SIZE,
										);
										const y = Math.round(
											phys.body.position.z /
												this.terrain.CHUNK_SIZE,
										);
										if (this.chunks[x] === undefined)
											this.chunks[x] = {};
										if (this.chunks[x][y] === undefined)
											this.chunks[x][y] = [];
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										});
									} */
								} else if (child.userData.type === "sphere") {
									let mass = 0;
									if (child.userData.hasOwnProperty("mass")) {
										mass = child.userData.mass;
									}
									let phys = new SphereCollider({
										radius: child.radius,
										mass: child.mass,
									});
									const position: THREE.Vector3 =
										child.position.clone();
									const rotation: THREE.Euler =
										child.rotation.clone();
									position.x += gltf.scene.position.x;
									position.y += gltf.scene.position.y;
									position.z += gltf.scene.position.z;
									rotation.x += gltf.scene.rotation.x;
									rotation.y += gltf.scene.rotation.y;
									rotation.z += gltf.scene.rotation.z;
									const quaternion =
										new THREE.Quaternion().setFromEuler(
											rotation,
										);
									phys.body.position.copy(
										Utility.cannonVector(position),
									);
									phys.body.quaternion.copy(
										Utility.cannonQuat(quaternion),
									);
									phys.body.updateAABB();

									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask =
											~CollisionGroups.TrimeshColliders;
										// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
										// shape.collisionFilterGroup = CollisionGroups.Default
									});

									if (lr == "L")
										this.addWorldObject(
											this.worldL,
											this.worldLObjects,
											phys.body,
										);
									if (lr == "R")
										this.addWorldObject(
											this.worldR,
											this.worldRObjects,
											phys.body,
										);

									/* if (
										optimize !== null &&
										optimize === "chunk"
									) {
										const x = Math.round(
											phys.body.position.x /
												this.terrain.CHUNK_SIZE,
										);
										const y = Math.round(
											phys.body.position.z /
												this.terrain.CHUNK_SIZE,
										);
										if (this.chunks[x] === undefined)
											this.chunks[x] = {};
										if (this.chunks[x][y] === undefined)
											this.chunks[x][y] = [];
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										});
									} */
								} else if (child.userData.type === "cylinder") {
									let radius = 1;
									let height = 1;
									let segment = 6;

									if (
										child.userData.hasOwnProperty("radius")
									) {
										radius = child.userData.radius;
									}
									if (
										child.userData.hasOwnProperty("height")
									) {
										height = child.userData.height;
									}
									if (
										child.userData.hasOwnProperty("segment")
									) {
										segment = child.userData.segment;
									}

									let phys = new CylinderCollider({
										radius1: radius,
										radius2: radius,
										height: height,
										segment: segment,
									});
									const position: THREE.Vector3 =
										child.position.clone();
									const rotation: THREE.Euler =
										child.rotation.clone();
									position.x += gltf.scene.position.x;
									position.y += gltf.scene.position.y;
									position.z += gltf.scene.position.z;
									rotation.x += gltf.scene.rotation.x;
									rotation.y += gltf.scene.rotation.y;
									rotation.z += gltf.scene.rotation.z;
									const quaternion =
										new THREE.Quaternion().setFromEuler(
											rotation,
										);
									phys.body.position.copy(
										Utility.cannonVector(position),
									);
									phys.body.quaternion.copy(
										Utility.cannonQuat(quaternion),
									);
									phys.body.updateAABB();

									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask =
											~CollisionGroups.TrimeshColliders;
										// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
										// shape.collisionFilterGroup = CollisionGroups.Default
									});

									if (lr == "L")
										this.addWorldObject(
											this.worldL,
											this.worldLObjects,
											phys.body,
										);
									if (lr == "R")
										this.addWorldObject(
											this.worldR,
											this.worldRObjects,
											phys.body,
										);

									/* if (
										optimize !== null &&
										optimize === "chunk"
									) {
										const x = Math.round(
											phys.body.position.x /
												this.terrain.CHUNK_SIZE,
										);
										const y = Math.round(
											phys.body.position.z /
												this.terrain.CHUNK_SIZE,
										);
										if (this.chunks[x] === undefined)
											this.chunks[x] = {};
										if (this.chunks[x][y] === undefined)
											this.chunks[x][y] = [];
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										});
									} */
								} else if (child.userData.type === "trimesh") {
									const position: THREE.Vector3 =
										child.position.clone();
									const rotation: THREE.Euler =
										child.rotation.clone();
									position.x += gltf.scene.position.x;
									position.y += gltf.scene.position.y;
									position.z += gltf.scene.position.z;
									rotation.x += gltf.scene.rotation.x;
									rotation.y += gltf.scene.rotation.y;
									rotation.z += gltf.scene.rotation.z;
									const quaternion =
										new THREE.Quaternion().setFromEuler(
											rotation,
										);
									let phys = new TrimeshCollider(child, {
										position:
											Utility.cannonVector(position),
										quaternion:
											Utility.cannonQuat(quaternion),
									});
									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask =
											CollisionGroups.Default |
											CollisionGroups.Characters |
											CollisionGroups.TrimeshColliders;
										// shape.collisionFilterGroup = CollisionGroups.TrimeshColliders
									});
									if (lr == "L")
										this.addWorldObject(
											this.worldL,
											this.worldLObjects,
											phys.body,
										);
									if (lr == "R")
										this.addWorldObject(
											this.worldR,
											this.worldRObjects,
											phys.body,
										);

									/* if (
										optimize !== null &&
										optimize === "chunk"
									) {
										const x = Math.round(
											phys.body.position.x /
												this.terrain.CHUNK_SIZE,
										);
										const y = Math.round(
											phys.body.position.z /
												this.terrain.CHUNK_SIZE,
										);
										if (this.chunks[x] === undefined)
											this.chunks[x] = {};
										if (this.chunks[x][y] === undefined)
											this.chunks[x][y] = [];
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										});
									} */
								} else if (
									child.userData.type === "heightfield"
								) {
									// child.visible = true
									let scale = 1;
									let height = 10;
									let width = 10;
									if (child.userData.hasOwnProperty("scale"))
										scale = child.userData.scale;
									if (
										child.userData.hasOwnProperty("visible")
									)
										child.visible = child.userData.visible;
									if (child.userData.hasOwnProperty("height"))
										height = child.userData.height;
									if (child.userData.hasOwnProperty("width"))
										width = child.userData.width;
									const position: THREE.Vector3 =
										child.position.clone();
									const rotation: THREE.Euler =
										child.rotation.clone();
									position.x += gltf.scene.position.x;
									position.y += gltf.scene.position.y;
									position.z += gltf.scene.position.z;
									rotation.x += gltf.scene.rotation.x;
									rotation.y += gltf.scene.rotation.y;
									rotation.z += gltf.scene.rotation.z;
									const quaternion =
										new THREE.Quaternion().setFromEuler(
											rotation,
										);
									let phys = new HeightMapCollider(child, {
										scale: scale,
										position:
											Utility.cannonVector(position),
										quaternion:
											Utility.cannonQuat(quaternion),
										height: height,
										width: width,
									});
									if (lr == "L")
										this.addWorldObject(
											this.worldL,
											this.worldLObjects,
											phys.body,
										);
									if (lr == "R")
										this.addWorldObject(
											this.worldR,
											this.worldRObjects,
											phys.body,
										);

									/* if (
										optimize !== null &&
										optimize === "chunk"
									) {
										const x = Math.round(
											phys.body.position.x /
												this.terrain.CHUNK_SIZE,
										);
										const y = Math.round(
											phys.body.position.z /
												this.terrain.CHUNK_SIZE,
										);
										if (this.chunks[x] === undefined)
											this.chunks[x] = {};
										if (this.chunks[x][y] === undefined)
											this.chunks[x][y] = [];
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										});
									} */
								}
							}
						} else if (child.userData.data === "physics_instance") {
							let optimize = null;
							if (child.userData.hasOwnProperty("optimize")) {
								optimize = child.userData.optimize;
							}
							if (child.userData.hasOwnProperty("type")) {
								child.visible = false;
								if (child.userData.type === "box") {
									let mass = 0;
									let scale_times = 1;
									if (child.userData.hasOwnProperty("mass")) {
										mass = child.userData.mass;
									}
									if (
										child.userData.hasOwnProperty(
											"force_scale",
										)
									) {
										if (
											child.userData.force_scale.hasOwnProperty(
												"times",
											)
										) {
											scale_times = Number(
												child.userData.force_scale
													.times,
											);
										}
									}
									const entI = child as THREE.InstancedMesh;
									const pos = new THREE.Vector3();
									const scale = new THREE.Vector3();
									const quat = new THREE.Quaternion();
									const matrix = new THREE.Matrix4();
									for (let i = 0; i < entI.count; i++) {
										entI.getMatrixAt(i, matrix);
										matrix.decompose(pos, quat, scale);

										let phys = new BoxCollider({
											size: new THREE.Vector3(
												(child.scale.x *
													scale_times *
													scale.x) /
													2,
												(child.scale.y *
													scale_times *
													scale.y) /
													2,
												(child.scale.z *
													scale_times *
													scale.z) /
													2,
											),
											mass: mass,
										});
										// pos.add(child.position)
										const position: THREE.Vector3 =
											child.position.clone();
										const rotation: THREE.Euler =
											new THREE.Euler().setFromQuaternion(
												quat,
											);
										position.x += gltf.scene.position.x;
										position.y += gltf.scene.position.y;
										position.z += gltf.scene.position.z;
										rotation.x += gltf.scene.rotation.x;
										rotation.y += gltf.scene.rotation.y;
										rotation.z += gltf.scene.rotation.z;
										const quaternion =
											new THREE.Quaternion().setFromEuler(
												rotation,
											);
										phys.body.position.copy(
											Utility.cannonVector(
												pos
													.add(position)
													.multiplyScalar(
														scale_times,
													),
											),
										);
										phys.body.quaternion.copy(
											Utility.cannonQuat(quaternion),
										);
										phys.body.updateAABB();

										phys.body.shapes.forEach((shape) => {
											shape.collisionFilterMask =
												~CollisionGroups.TrimeshColliders;
											// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
											// shape.collisionFilterGroup = CollisionGroups.Default
										});
										if (lr == "L")
											this.addWorldObject(
												this.worldL,
												this.worldLObjects,
												phys.body,
											);
										if (lr == "R")
											this.addWorldObject(
												this.worldR,
												this.worldRObjects,
												phys.body,
											);

										/* if (
											optimize !== null &&
											optimize === "chunk"
										) {
											const x = Math.round(
												phys.body.position.x /
													this.terrain.CHUNK_SIZE,
											);
											const y = Math.round(
												phys.body.position.z /
													this.terrain.CHUNK_SIZE,
											);
											if (this.chunks[x] === undefined)
												this.chunks[x] = {};
											if (this.chunks[x][y] === undefined)
												this.chunks[x][y] = [];
											this.chunks[x][y].push({
												collider: phys,
												is_inside: true,
											});
										} */
									}
								} else if (child.userData.type === "trimesh") {
									let scale_times = 1;
									if (
										child.userData.hasOwnProperty(
											"force_scale",
										)
									) {
										if (
											child.userData.force_scale.hasOwnProperty(
												"times",
											)
										) {
											scale_times = Number(
												child.userData.force_scale
													.times,
											);
										}
									}
									const entI = child as THREE.InstancedMesh;
									const pos = new THREE.Vector3();
									const scale = new THREE.Vector3();
									const quat = new THREE.Quaternion();
									const matrix = new THREE.Matrix4();
									for (let i = 0; i < entI.count; i++) {
										entI.getMatrixAt(i, matrix);
										matrix.decompose(pos, quat, scale);
										let phys = new TrimeshCollider(
											child,
											{},
										);
										// pos.add(child.position)
										const position: THREE.Vector3 =
											child.position.clone();
										const rotation: THREE.Euler =
											new THREE.Euler().setFromQuaternion(
												quat,
											);
										position.x += gltf.scene.position.x;
										position.y += gltf.scene.position.y;
										position.z += gltf.scene.position.z;
										rotation.x += gltf.scene.rotation.x;
										rotation.y += gltf.scene.rotation.y;
										rotation.z += gltf.scene.rotation.z;
										const quaternion =
											new THREE.Quaternion().setFromEuler(
												rotation,
											);
										phys.body.position.copy(
											Utility.cannonVector(
												pos
													.add(position)
													.multiplyScalar(
														scale_times,
													),
											),
										);
										phys.body.quaternion.copy(
											Utility.cannonQuat(quaternion),
										);
										phys.body.updateAABB();
										phys.body.shapes.forEach((shape) => {
											shape.collisionFilterMask =
												CollisionGroups.Default |
												CollisionGroups.Characters |
												CollisionGroups.TrimeshColliders;
											// shape.collisionFilterGroup = CollisionGroups.TrimeshColliders
										});
										if (lr == "L")
											this.addWorldObject(
												this.worldL,
												this.worldLObjects,
												phys.body,
											);
										if (lr == "R")
											this.addWorldObject(
												this.worldR,
												this.worldRObjects,
												phys.body,
											);

										/* if (
											optimize !== null &&
											optimize === "chunk"
										) {
											const x = Math.round(
												phys.body.position.x /
													this.terrain.CHUNK_SIZE,
											);
											const y = Math.round(
												phys.body.position.z /
													this.terrain.CHUNK_SIZE,
											);
											if (this.chunks[x] === undefined)
												this.chunks[x] = {};
											if (this.chunks[x][y] === undefined)
												this.chunks[x][y] = [];
											this.chunks[x][y].push({
												collider: phys,
												is_inside: true,
											});
										} */
									}
								}
							}
						} /* else if (child.userData.data === "path") {
							this.paths.push(new Path(child));
						} else if (child.userData.data === "scenario") {
							this.scenarios.push(
								new Scenario(
									sub_name,
									child,
									this,
									gltf.scene.position,
									gltf.scene.rotation,
								),
							);
						} else if (child.userData.data === "portal") {
							let col: number = (
								(child as THREE.Mesh)
									.material as THREE.MeshBasicMaterial
							).color.getHex();
							child.visible = false;
							const portal = new Portal(col, null);
							if (child.userData.hasOwnProperty("name")) {
								portal.name = child.userData.name;
							}
							if (
								child.userData.hasOwnProperty("linked_portal")
							) {
								portal.link_name = child.userData.linked_portal;
							}

							const position: THREE.Vector3 =
								child.position.clone();
							const rotation: THREE.Euler =
								child.rotation.clone();
							position.x += gltf.scene.position.x;
							position.y += gltf.scene.position.y;
							position.z += gltf.scene.position.z;
							rotation.x += gltf.scene.rotation.x;
							rotation.y += gltf.scene.rotation.y;
							rotation.z += gltf.scene.rotation.z;
							const quaternion =
								new THREE.Quaternion().setFromEuler(rotation);

							portal.mesh.position.copy(position);
							portal.mesh.quaternion.copy(quaternion);
							this.addSceneObject(portal.mesh);

							if (this.player !== null)
								portal.view_camera =
									this.player.cameraOperator.camera;
							// const helper = new THREE.CameraHelper(portal.camera)
							// this.addSceneObject(helper)
							this.portals.push(portal);
						} */
					}
				}

				// client
				if (child.hasOwnProperty("userData")) {
					if (child.type === "Mesh") {
						// this.csm.setupMaterial(child.material);
						/* if (child.material.name === "ocean") {
							// only sketchbook
							if (child.userData.name === "Plane.002") {
								child.position.y += 10;
							}
							let ocean = new Ocean(child, this);
							this.add(ocean);
							// this.oceans.push(ocean)
							this.clientEntity.push(ocean);
						} else */
						/* if (child.material.name === "grass") {
							// only sketchbook
							let instances = 300000;
							if (child.material.hasOwnProperty("userData")) {
								if (
									child.material.userData.hasOwnProperty(
										"instances",
									)
								) {
									instances =
										child.material.userData.instances;
								}
							}
							const position: THREE.Vector3 =
								child.position.clone();
							position.x += gltf.scene.position.x;
							position.y += gltf.scene.position.y;
							position.z += gltf.scene.position.z;
							let grass = new Grass(
								{
									scale: child.scale.clone(),
									position: position,
								},
								this,
								instances,
							);
							this.add(grass);
							// this.grasses.push(grass)
							this.clientEntity.push(grass);
						} */
					}
				}
			});

			if (lr == "L")
				this.addSceneObject(
					this.sceneL,
					this.sceneLObjects,
					gltf.scene,
				);
			if (lr == "R")
				this.addSceneObject(
					this.sceneR,
					this.sceneRObjects,
					gltf.scene,
				);
		};

		const loader_gltf = new GLTFLoader();
		loader_gltf.load(
			model_path,
			(gltf: GLTF) => {
				read_model(gltf, "L");
			},
			(xhr) => {
				if (xhr.lengthComputable) {
					console.log((xhr.loaded / xhr.total) * 100.0 + "% loaded");
				}
			},
			(error) => {
				console.error(
					"An error happened while loading the GLB:",
					error,
				);
			},
		);

		const loader_json = new THREE.ObjectLoader();
		loader_json.load(
			model_path + ".json",
			(object: any) => {
				read_model({scene:object} as GLTF, "R");
			},
			(xhr) => {
				console.log((xhr.loaded / xhr.total) * 100.0 + "% loaded");
			},
			(error) => {
				console.error(
					"An error happened while loading the JSON:",
					error,
				);
			},
		);
	}

	private addSceneObject(
		scene: THREE.Scene,
		sceneObjects: THREE.Object3D[],
		object: THREE.Object3D,
	) {
		if (_.includes(sceneObjects, object)) return;
		sceneObjects.push(object);
		scene.add(object);
	}

	private removeSceneObject(
		scene: THREE.Scene,
		sceneObjects: THREE.Object3D[],
		object: THREE.Object3D,
	) {
		if (!_.includes(sceneObjects, object)) return;
		scene.remove(object);
		_.pull(sceneObjects, object);
	}

	private addWorldObject(
		world: CANNON.World,
		worldObjects: CANNON.Body[],
		object: CANNON.Body,
	) {
		if (_.includes(worldObjects, object)) return;
		worldObjects.push(object);
		world.addBody(object);
	}

	private removeWorldObject(
		world: CANNON.World,
		worldObjects: CANNON.Body[],
		object: CANNON.Body,
	) {
		if (!_.includes(worldObjects, object)) return;
		world.removeBody(object);
		_.pull(worldObjects, object);
	}

	private clearScene() {
		for (let i = 0; i < this.worldLObjects.length; i++) {
			this.removeWorldObject(
				this.worldL,
				this.worldLObjects,
				this.worldLObjects[i],
			);
			i--;
		}
		for (let i = 0; i < this.worldRObjects.length; i++) {
			this.removeWorldObject(
				this.worldR,
				this.worldRObjects,
				this.worldRObjects[i],
			);
			i--;
		}
		for (let i = 0; i < this.sceneLObjects.length; i++) {
			this.removeSceneObject(
				this.sceneL,
				this.sceneLObjects,
				this.sceneLObjects[i],
			);
			i--;
		}
		for (let i = 0; i < this.sceneRObjects.length; i++) {
			this.removeSceneObject(
				this.sceneR,
				this.sceneRObjects,
				this.sceneRObjects[i],
			);
			i--;
		}
	}

	private animate() {
		this.cannonDebugRendererL.update();
		this.cannonDebugRendererR.update();

		this.renderer.setScissor(0, 0, this.sliderPos, window.innerHeight);
		this.renderer.render(this.sceneL, this.camera);

		this.renderer.setScissor(
			this.sliderPos,
			0,
			window.innerWidth,
			window.innerHeight,
		);
		this.renderer.render(this.sceneR, this.camera);
	}
}
