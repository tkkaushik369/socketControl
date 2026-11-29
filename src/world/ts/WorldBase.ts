import * as THREE from 'three'
import * as CANNON from 'cannon-es'
import * as _ from 'lodash'
import { Player } from './Core/Player'
import { IUpdatable } from './Interfaces/IUpdatable'
import { Utility } from './Core/Utility'
import { BoxCollider } from './Physics/Colliders/BoxCollider'
import { SphereCollider } from './Physics/Colliders/SphereCollider'
import { CylinderCollider } from './Physics/Colliders/CylinderCollider'
import { TrimeshCollider } from './Physics/Colliders/TrimeshCollider'
import { HeightMapCollider } from './Physics/Colliders/HeightMapCollider'
import { CollisionGroups } from './Enums/CollisionGroups'
import { EntityType } from './Enums/EntityType'
import { Path } from './Worldentities/Path'
import { Scenario } from './Worldentities/Scenario'
import { TabPageApi } from 'tweakpane'
import { IWorldEntity } from './Interfaces/IWorldEntity'
import { Character } from './Characters/Character'
import { Vehicle } from './Vehicles/Vehicle'
import { Train } from './Vehicles/Train'
import { getMapConfig, MapConfigType, MapInstanceConfig } from './MapConfigs'
import { Water } from './Worldentities/Water'
import { BaseScene } from './MapConfigs/BaseScene'
import { ShapeEntityBase } from './Physics/ShapeEntity/ShapeEntityBase'
import { LoadingManager } from './Core/LoadingManager'
import { ICollider } from './Interfaces/ICollider'
import { Terrain } from './Worldentities/GridCity/Terrain'
import { Portal } from './Worldentities/Portal'

export abstract class WorldBase {
	public worldId: string | null = null
	public physicsFrameRate: number
	public physicsFrameTime: number
	private worldClock: THREE.Clock
	private requestDelta: number
	private logicDelta: number
	private sinceLastFrame: number
	public timeScaleTarget: number

	public sunConf = {
		elevation: 60,
		azimuth: 45,
	}
	public scene: THREE.Scene
	public world: CANNON.World
	public users: { [id: string]: Player } = {}

	public settings: { [id: string]: any }
	public updatables: IUpdatable[]
	public paths: Path[]
	public scenarios: Scenario[]
	public scenariosCalls: { [id: string]: any }
	public lastScenarioID: string | null
	public mapLoadFinishCallBack: Function | null
	public MapConfig: { [id: string]: MapConfigType }
	public maps: {
		[id: string]: {
			map_data: {
				[sid: string]: {
					mapAnimation: any[]
					mapMixer: THREE.AnimationMixer | null
				}
			}
			map_func: () => Promise<void>
		}
	}
	// private mapAnimation: any[]
	// private mapMixer: THREE.AnimationMixer | null
	public lastMapID: string | null
	public characters: Character[]
	public vehicles: Vehicle[]
	public trains: Train[]
	public waters: Water[]
	public shapes: ShapeEntityBase[]
	public portals: Portal[]
	protected clientEntity: IWorldEntity[] = []

	private terrain: Terrain
	private chunks: { [id1: number]: { [id2: number]: { collider: ICollider; is_inside: boolean }[] } }
	private last_chunk_pos: THREE.Vector2[]

	public sceneObjects: THREE.Object3D[]
	public worldObjects: CANNON.Body[]

	public chatData: { from: string; message: string }[]
	public loadingManager: LoadingManager

	// server
	protected updatePhysicsCallback: Function | null
	public runner: ReturnType<typeof setInterval> | null
	protected baseRootPath: string

	// client
	public player: Player | null
	public isClient: boolean
	protected doPhysics: boolean
	public scenarioGUIFolderCallback: TabPageApi | null
	public launchMapCallback: Function | null
	public launchScenarioCallback: Function | null
	public boxSize: THREE.Vector3 = new THREE.Vector3()
	public listener: THREE.AudioListener | null

	constructor(maps: MapConfigType[], baseRootPath: string, isClient: boolean = false) {
		// bind functions
		this.getPATH = this.getPATH.bind(this)
		this.getGLTF = this.getGLTF.bind(this)
		this.getJSON = this.getJSON.bind(this)
		this.CreateWorker = this.CreateWorker.bind(this)
		this.registerUpdatable = this.registerUpdatable.bind(this)
		this.unregisterUpdatable = this.unregisterUpdatable.bind(this)
		this.addTerrainFollower = this.addTerrainFollower.bind(this)
		this.removeTerrainFollower = this.removeTerrainFollower.bind(this)
		this.scrollTheTimeScale = this.scrollTheTimeScale.bind(this)
		this.addSceneObject = this.addSceneObject.bind(this)
		this.removeSceneObject = this.removeSceneObject.bind(this)
		this.addWorldObject = this.addWorldObject.bind(this)
		this.removeWorldObject = this.removeWorldObject.bind(this)
		this.isOutOfBounds = this.isOutOfBounds.bind(this)
		this.outOfBoundsRespawn = this.outOfBoundsRespawn.bind(this)
		this.zeroBody = this.zeroBody.bind(this)
		this.clearScene = this.clearScene.bind(this)
		this.loadScene = this.loadScene.bind(this)
		this.linkPortals = this.linkPortals.bind(this)
		this.launchScenario = this.launchScenario.bind(this)
		this.restartScenario = this.restartScenario.bind(this)
		this.clearEntities = this.clearEntities.bind(this)
		this.update = this.update.bind(this)
		this.updatePhysics = this.updatePhysics.bind(this)

		// init
		this.player = null
		this.physicsFrameRate = 35
		this.physicsFrameTime = 1 / this.physicsFrameRate
		this.worldClock = new THREE.Clock()
		this.requestDelta = this.worldClock.getDelta()
		this.logicDelta = this.requestDelta
		this.sinceLastFrame = 0
		this.timeScaleTarget = 1
		this.updatables = []
		this.paths = []
		this.scenarios = []
		this.lastScenarioID = null
		this.mapLoadFinishCallBack = null
		this.maps = {}

		// this.mapAnimation = []
		// this.mapMixer = null
		this.lastMapID = null
		this.characters = []
		this.vehicles = []
		this.trains = []
		this.waters = []
		this.shapes = []

		this.portals = []
		this.clientEntity = []

		this.terrain = new Terrain()
		this.chunks = {}
		this.last_chunk_pos = []

		this.sceneObjects = []
		this.worldObjects = []
		this.chatData = []

		this.updatePhysicsCallback = null
		this.runner = null
		this.baseRootPath = baseRootPath

		this.isClient = isClient
		this.doPhysics = true
		this.scenarioGUIFolderCallback = null
		this.launchMapCallback = null
		this.launchScenarioCallback = null
		this.listener = null
		this.loadingManager = new LoadingManager(this)

		// Maps
		this.MapConfig = getMapConfig(this, maps)
		Object.keys(this.MapConfig).forEach((mn) => {
			this.maps[this.MapConfig[mn].name] = {
				map_func: async () => {},
				map_data: {},
			}
			this.maps[this.MapConfig[mn].name].map_func = async () => {
				await this.launchMap(
					this.MapConfig[mn].name,
					this.MapConfig[mn].isCallback,
					this.MapConfig[mn].isLaunched
				)
			}
		})
		// console.log(this.maps, MapConfig)

		// Settings
		this.settings = {
			Time_Scale: 1,

			// Client
			Pointer_Lock: true,
			Mouse_Sensitivity: 0.2,
			Debug_Physics_Engine: false,
			Debug_Physics: false,
			Debug_Physics_Wireframe: true,
			Debug_Physics_MeshOpacity: 1,
			Debug_Physics_MeshEdges: false,
			Debug_FPS: true,
			Debug_Helper: false,
			Debug_Pings: true,
			Debug_Controls: true,
			Debug_Console: false,
			PostProcess: false,
			Textures: true,
			Shadows: true,
			FXAA: true,
			Outline: true,
			UnrealBloom: false,
			UnrealBloom_threshold: 0.6,
			UnrealBloom_strength: 0.2,
			UnrealBloom_radius: 0.3,
			SyncSun: true,
			SyncInputs: true,
		}
		this.scenariosCalls = {}

		// fog
		let fog = new THREE.Fog(0x222222, 100, 2000)

		// Scene
		this.scene = new THREE.Scene()
		this.scene.fog = fog

		// World
		this.world = new CANNON.World()
		this.world.gravity.set(0, -9.81, 0)
		this.world.broadphase = new CANNON.SAPBroadphase(this.world)

		const solver = new CANNON.GSSolver()
		solver.iterations = 50
		solver.tolerance = 0.0001

		this.world.solver = new CANNON.SplitSolver(solver)
		this.world.allowSleep = false
	}

	public getPATH(path: string) {
		// return this.isClient ? './models/' + path : './dist/' + 'client/models/' + path + '.json'
		return this.isClient ? '../' + path : (!Utility.isElectron() ? './dist/' : './.webpack/renderer/') + path
	}

	public getGLTF(path: string, callback: Function) {
		return this.getPATH('client/models/' + path) //+ (this.isClient ? '' : '.json')
	}

	public getJSON(path: string, callback: Function) {
		return { path: this.getPATH('client/models/MapConfigs/' + path) }
	}

	public CreateWorker(msgFunc: Function): any {
		return null
	}

	public add(worldEntity: IWorldEntity): void {
		worldEntity.addToWorld(this)
		this.registerUpdatable(worldEntity)
		this.addTerrainFollower(worldEntity)
	}

	public remove(worldEntity: IWorldEntity): void {
		worldEntity.removeFromWorld(this)
		this.unregisterUpdatable(worldEntity)
		this.removeTerrainFollower(worldEntity)
	}

	public registerUpdatable(registree: IUpdatable): void {
		this.updatables.push(registree)
		this.updatables.sort((a, b) => (a.updateOrder > b.updateOrder ? 1 : -1))
	}

	public unregisterUpdatable(registree: IUpdatable): void {
		_.pull(this.updatables, registree)
	}

	private addTerrainFollower(worldEntity: IWorldEntity) {
		switch (worldEntity.entityType) {
			case EntityType.Character: {
				this.terrain.followObject.push(worldEntity as Character)
				break
			}
			case EntityType.Airplane:
			case EntityType.Car:
			case EntityType.Helicopter:
			case EntityType.Train: {
				this.terrain.followObject.push(worldEntity as Vehicle)
				break
			}
			case EntityType.Shape: {
				this.terrain.followObject.push((worldEntity as ShapeEntityBase).obj)
				break
			}
			default: {
				break
			}
		}
	}
	private removeTerrainFollower(worldEntity: IWorldEntity) {
		switch (worldEntity.entityType) {
			case EntityType.Character: {
				_.pull(this.terrain.followObject, worldEntity as Character)
				break
			}
			case EntityType.Airplane:
			case EntityType.Car:
			case EntityType.Helicopter:
			case EntityType.Train: {
				_.pull(this.terrain.followObject, worldEntity as Vehicle)
				break
			}
			case EntityType.Shape: {
				_.pull(this.terrain.followObject, (worldEntity as ShapeEntityBase).obj)
				break
			}
			default: {
				break
			}
		}
	}

	public scrollTheTimeScale(scrollAmount: number): void {
		// Changing time scale with scroll wheel
		const timeScaleBottomLimit = 0.003
		const timeScaleChangeSpeed = 1.3

		if (scrollAmount > 0) {
			this.timeScaleTarget /= timeScaleChangeSpeed
			if (this.timeScaleTarget < timeScaleBottomLimit) this.timeScaleTarget = 0
		} else {
			this.timeScaleTarget *= timeScaleChangeSpeed
			if (this.timeScaleTarget < timeScaleBottomLimit) this.timeScaleTarget = timeScaleBottomLimit
			this.timeScaleTarget = Math.min(this.timeScaleTarget, 1)
		}
	}

	public addSceneObject(object: any) {
		if (_.includes(this.sceneObjects, object)) return
		this.sceneObjects.push(object)
		this.scene.add(object)
	}

	public removeSceneObject(object: any) {
		if (!_.includes(this.sceneObjects, object)) return
		this.scene.remove(object)
		_.pull(this.sceneObjects, object)
	}

	public addWorldObject(object: CANNON.Body) {
		if (!this.settings.Debug_Physics_Engine && this.isClient && this.worldId !== null) return
		if (_.includes(this.worldObjects, object)) return
		this.worldObjects.push(object)
		this.world.addBody(object)
	}

	public removeWorldObject(object: CANNON.Body) {
		// if (!this.settings.Debug_Physics_Engine && (this.isClient && this.worldId !== null)) return
		if (!_.includes(this.worldObjects, object)) return
		this.world.removeBody(object)
		_.pull(this.worldObjects, object)
	}

	public isOutOfBounds(position: CANNON.Vec3): boolean {
		let inside = true
		let belowSeaLevel = false

		switch (this.lastMapID) {
			case 'sketchbook': {
				inside =
					position.x > -211.882 &&
					position.x < 211.882 &&
					position.z > -169.098 &&
					position.z < 153.232 &&
					position.y > 0.107
				belowSeaLevel = position.y < 14.989
				break
			}
			default: {
				let equi = new THREE.Vector3().copy(this.boxSize)
				equi = equi.multiplyScalar(2)
				inside =
					position.x > -equi.x &&
					position.x < equi.x &&
					position.z > -equi.z &&
					position.z < equi.z &&
					position.y > -equi.y
				belowSeaLevel = position.y < equi.y
				break
			}
		}

		return !inside && belowSeaLevel
	}

	public outOfBoundsRespawn(body: CANNON.Body, position?: CANNON.Vec3): void {
		let newPos = position || new CANNON.Vec3(0, 16, 0)
		let newQuat = new CANNON.Quaternion(0, 0, 0, 1)

		body.position.copy(newPos)
		body.interpolatedPosition.copy(newPos)
		body.quaternion.copy(newQuat)
		body.interpolatedQuaternion.copy(newQuat)
		body.velocity.setZero()
		body.angularVelocity.setZero()
	}
	public outOfBoundsRespawnTrain(train: Train, position?: CANNON.Vec3): void {
		let newPos = position || new CANNON.Vec3(0, 16, 0)
		let newQuat = new CANNON.Quaternion(0, 0, 0, 1)

		train.setPosition(newPos.x, newPos.y, newPos.z)
		train.resetRotation(newQuat)

		train.setMotorSpeed(1, false)
		setTimeout(() => {
			train.setMotorSpeed(train.maxMotorSpeed)
		}, 3000)
	}

	public zeroBody(body: CANNON.Body) {
		// Position
		body.position.setZero()
		body.previousPosition.setZero()
		body.interpolatedPosition.setZero()
		body.initPosition.setZero()

		// orientation
		body.quaternion.set(0, 0, 0, 1)
		body.initQuaternion.set(0, 0, 0, 1)
		body.previousQuaternion.set(0, 0, 0, 1)
		body.interpolatedQuaternion.set(0, 0, 0, 1)

		// Velocity
		body.velocity.setZero()
		body.initVelocity.setZero()
		body.angularVelocity.setZero()
		body.initAngularVelocity.setZero()

		// Force
		body.force.setZero()
		body.torque.setZero()

		// Sleep state reset
		body.sleepState = 0
		body.timeLastSleepy = 0
		body.wakeUpAfterNarrowphase = false
	}

	public clearScene() {
		for (let i = 0; i < this.worldObjects.length; i++) {
			this.removeWorldObject(this.worldObjects[i])
			i--
		}
		for (let i = 0; i < this.sceneObjects.length; i++) {
			this.removeSceneObject(this.sceneObjects[i])
			i--
		}
		if (this.scenarioGUIFolderCallback !== null) {
			for (let i = 0; i < this.scenarioGUIFolderCallback.children.length; i++) {
				this.scenarioGUIFolderCallback.children[i].dispose()
				i--
			}
		}
		Object.keys(this.scenariosCalls).forEach((key) => {
			delete this.scenariosCalls[key]
		})
		this.last_chunk_pos = []
	}

	public async launchMap(mapID: string, isCallback: boolean, isLaunched: boolean = true) {
		this.clearEntities(true)
		this.clearScene()
		this.maps[mapID].map_data = {}
		const boundingBox = new THREE.Box3()

		const onSceneCollect = (map: MapConfigType, instance: MapInstanceConfig, gltf: any) => {
			this.lastMapID = map.name
			const mapAnimation = gltf.animations
			const mapMixer = new THREE.AnimationMixer(gltf.scene)
			if (mapAnimation.length > 0) {
				let clip = THREE.AnimationClip.findByName(mapAnimation, 'idle')
				if (clip === null) clip = THREE.AnimationClip.findByName(mapAnimation, mapAnimation[0].name)
				if (clip !== null) {
					let action = mapMixer.clipAction(clip)
					mapMixer.stopAllAction()
					action.fadeIn(0.3)
					action.play()
				}
			}

			this.maps[mapID].map_data[instance.subName] = {
				mapAnimation: mapAnimation,
				mapMixer: mapMixer,
			}

			gltf.scene.position.x = instance.position.x
			gltf.scene.position.y = instance.position.y
			gltf.scene.position.z = instance.position.z

			gltf.scene.rotation.x = instance.rotation.x
			gltf.scene.rotation.y = instance.rotation.y
			gltf.scene.rotation.z = instance.rotation.z

			const box = new THREE.Box3().setFromObject(gltf.scene, true)
			boundingBox.union(box)

			this.loadScene(gltf, instance.subName /* , instance.isMain ? isLaunched : false */)
			if (this.mapLoadFinishCallBack) this.mapLoadFinishCallBack()
		}

		const loadGLTF = (path: string): Promise<any> => {
			return new Promise((resolve) => {
				this.getGLTF(path, (gltf: any) => {
					resolve(gltf)
				})
			})
		}

		const loadMapInstance = async (map: MapConfigType, instance: MapInstanceConfig): Promise<void> => {
			let gltf: any

			if (instance.mapCaller instanceof BaseScene) {
				gltf = instance.mapCaller.getScene()
				// onSceneCollect(map, instance, gltf)
			} else {
				// console.log(instance.mapCaller)
				if (typeof instance.mapCaller === 'object' && Object.keys(instance.mapCaller).length == 2) {
					// onSceneCollect(map, instance, instance.mapCaller)
					gltf = instance.mapCaller
				} else {
					// this.getGLTF(instance.mapCaller, (gltf: any) => {
					// 	onSceneCollect(map, instance, gltf)
					// })
					gltf = await loadGLTF(instance.mapCaller)
				}
			}
			onSceneCollect(map, instance, gltf)

			instance.portal.forEach((inter_portal) => {
				const portal = new Portal(Number(inter_portal.color), null)
				portal.name = inter_portal.name
				portal.link_name = inter_portal.link_name

				const position: THREE.Vector3 = new THREE.Vector3()
				const rotation: THREE.Euler = new THREE.Euler()
				position.x = inter_portal.position.x
				position.y = inter_portal.position.y
				position.z = inter_portal.position.z
				rotation.x = inter_portal.rotation.x
				rotation.y = inter_portal.rotation.y
				rotation.z = inter_portal.rotation.z
				const quaternion = new THREE.Quaternion().setFromEuler(rotation)

				portal.mesh.position.copy(position)
				portal.mesh.quaternion.copy(quaternion)
				this.addSceneObject(portal.mesh)

				if (this.player !== null) portal.view_camera = this.player.cameraOperator.camera
				// const helper = new THREE.CameraHelper(portal.camera)
				// this.addSceneObject(helper)
				this.portals.push(portal)
			})
		}

		if (isCallback) {
			if (this.launchMapCallback !== null) {
				this.launchMapCallback(mapID)
			}
		} else {
			// const MapConfig = getMapConfig(this)
			const MapConfig = this.MapConfig
			if (MapConfig[mapID] !== undefined) {
				const map = MapConfig[mapID]

				if (map === undefined) {
					console.warn(`Map not found: ${mapID}`)
					return
				}

				// if (map.name == mapID) {
				const mapInstances = map.subMaps ?? []
				if (mapInstances.length === 0) {
					console.warn(`No map instances defined for ${mapID}`)
					return
				}

				// console.log(map.name)
				for (const instance of mapInstances) {
					await loadMapInstance(map, instance)
				}

				boundingBox.getSize(this.boxSize)

				this.linkPortals()
				let defaultScenarioID: string | null = null
				// console.log(this.scenarios)
				for (const scenario of this.scenarios) {
					if (scenario.default) {
						defaultScenarioID = scenario.name
						break
					}
				}
				// console.log('defaultScenarioID', defaultScenarioID)
				if (isLaunched) if (defaultScenarioID !== null) this.launchScenario(defaultScenarioID, false)
				/* if (map.mapCaller instanceof BaseScene) {
						const gltf = map.mapCaller.getScene()
						onSceneCollect(map, gltf)
					} else {
						// console.log(map.mapCaller)
						if (typeof map.mapCaller === 'object' && Object.keys(map.mapCaller).length == 2) {
							onSceneCollect(map, map.mapCaller)
						} else {
							this.getGLTF(map.mapCaller, (gltf: any) => {
								onSceneCollect(map, gltf)
							})
						}
					} */
				// }
			}
		}
	}

	public loadScene(gltf: any, sub_name: string /* , isLaunch: boolean = true */) {
		// this.clearEntities(true)
		// this.clearScene()

		gltf.scene.traverse((child: any) => {
			if (child.hasOwnProperty('userData')) {
				if (child.type === 'Mesh') {
					Utility.setupMeshProperties(child, this.isClient)

					if (child.material.name === 'ocean') {
						if (false) {
							const width = 100,
								length = 100
							const water = new Water(new THREE.PlaneGeometry(width, length, 100, 100), {
								textureWidth: width,
								textureHeight: length,
								/* waterNormals: new THREE.TextureLoader().load(
									'./images/waternormals.jpg',
									function (texture) {
										texture.wrapS = texture.wrapT = THREE.RepeatWrapping
									}
								), */
								sunDirection: new THREE.Vector3(),
								sunColor: 0xffffff,
								waterColor: 0x001e0f,
								distortionScale: 8,
								fog: this.scene.fog !== undefined,
								side: THREE.DoubleSide,
							})
							water.uID = 'test'
							water.rotateX(-Math.PI / 2)
							water.position.set(110, 25, -160)
							water.addFloaters(8)
							this.add(water)
						}
					}
				}

				if (child.userData.hasOwnProperty('data')) {
					if (child.userData.data === 'physics') {
						let optimize = null
						if (child.userData.hasOwnProperty('optimize')) {
							optimize = child.userData.optimize
						}
						if (child.userData.hasOwnProperty('type')) {
							child.visible = false
							if (child.userData.type === 'box') {
								let mass = 0
								if (child.userData.hasOwnProperty('mass')) {
									mass = child.userData.mass
								}
								let phys = new BoxCollider({
									size: new THREE.Vector3(child.scale.x, child.scale.y, child.scale.z),
									mass: mass,
								})
								const position: THREE.Vector3 = child.position.clone()
								const rotation: THREE.Euler = child.rotation.clone()
								position.x += gltf.scene.position.x
								position.y += gltf.scene.position.y
								position.z += gltf.scene.position.z
								rotation.x += gltf.scene.rotation.x
								rotation.y += gltf.scene.rotation.y
								rotation.z += gltf.scene.rotation.z
								const quaternion = new THREE.Quaternion().setFromEuler(rotation)
								phys.body.position.copy(Utility.cannonVector(position))
								phys.body.quaternion.copy(Utility.cannonQuat(quaternion))
								phys.body.updateAABB()

								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders
									// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
									// shape.collisionFilterGroup = CollisionGroups.Default
								})
								this.addWorldObject(phys.body)

								if (optimize !== null && optimize === 'chunk') {
									const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
									const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
									if (this.chunks[x] === undefined) this.chunks[x] = {}
									if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
									this.chunks[x][y].push({
										collider: phys,
										is_inside: true,
									})
								}
							} else if (child.userData.type === 'sphere') {
								let mass = 0
								if (child.userData.hasOwnProperty('mass')) {
									mass = child.userData.mass
								}
								let phys = new SphereCollider({
									radius: child.radius,
									mass: child.mass,
								})
								const position: THREE.Vector3 = child.position.clone()
								const rotation: THREE.Euler = child.rotation.clone()
								position.x += gltf.scene.position.x
								position.y += gltf.scene.position.y
								position.z += gltf.scene.position.z
								rotation.x += gltf.scene.rotation.x
								rotation.y += gltf.scene.rotation.y
								rotation.z += gltf.scene.rotation.z
								const quaternion = new THREE.Quaternion().setFromEuler(rotation)
								phys.body.position.copy(Utility.cannonVector(position))
								phys.body.quaternion.copy(Utility.cannonQuat(quaternion))
								phys.body.updateAABB()

								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders
									// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
									// shape.collisionFilterGroup = CollisionGroups.Default
								})

								this.addWorldObject(phys.body)

								if (optimize !== null && optimize === 'chunk') {
									const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
									const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
									if (this.chunks[x] === undefined) this.chunks[x] = {}
									if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
									this.chunks[x][y].push({
										collider: phys,
										is_inside: true,
									})
								}
							} else if (child.userData.type === 'cylinder') {
								let radius = 1
								let height = 1
								let segment = 6

								if (child.userData.hasOwnProperty('radius')) {
									radius = child.userData.radius
								}
								if (child.userData.hasOwnProperty('height')) {
									height = child.userData.height
								}
								if (child.userData.hasOwnProperty('segment')) {
									segment = child.userData.segment
								}

								let phys = new CylinderCollider({
									radius1: radius,
									radius2: radius,
									height: height,
									segment: segment,
								})
								const position: THREE.Vector3 = child.position.clone()
								const rotation: THREE.Euler = child.rotation.clone()
								position.x += gltf.scene.position.x
								position.y += gltf.scene.position.y
								position.z += gltf.scene.position.z
								rotation.x += gltf.scene.rotation.x
								rotation.y += gltf.scene.rotation.y
								rotation.z += gltf.scene.rotation.z
								const quaternion = new THREE.Quaternion().setFromEuler(rotation)
								phys.body.position.copy(Utility.cannonVector(position))
								phys.body.quaternion.copy(Utility.cannonQuat(quaternion))
								phys.body.updateAABB()

								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders
									// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
									// shape.collisionFilterGroup = CollisionGroups.Default
								})

								this.addWorldObject(phys.body)

								if (optimize !== null && optimize === 'chunk') {
									const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
									const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
									if (this.chunks[x] === undefined) this.chunks[x] = {}
									if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
									this.chunks[x][y].push({
										collider: phys,
										is_inside: true,
									})
								}
							} else if (child.userData.type === 'trimesh') {
								const position: THREE.Vector3 = child.position.clone()
								const rotation: THREE.Euler = child.rotation.clone()
								position.x += gltf.scene.position.x
								position.y += gltf.scene.position.y
								position.z += gltf.scene.position.z
								rotation.x += gltf.scene.rotation.x
								rotation.y += gltf.scene.rotation.y
								rotation.z += gltf.scene.rotation.z
								const quaternion = new THREE.Quaternion().setFromEuler(rotation)
								let phys = new TrimeshCollider(child, {
									position: Utility.cannonVector(position),
									quaternion: Utility.cannonQuat(quaternion),
								})
								phys.body.shapes.forEach((shape) => {
									shape.collisionFilterMask =
										CollisionGroups.Default |
										CollisionGroups.Characters |
										CollisionGroups.TrimeshColliders
									// shape.collisionFilterGroup = CollisionGroups.TrimeshColliders
								})
								this.addWorldObject(phys.body)

								if (optimize !== null && optimize === 'chunk') {
									const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
									const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
									if (this.chunks[x] === undefined) this.chunks[x] = {}
									if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
									this.chunks[x][y].push({
										collider: phys,
										is_inside: true,
									})
								}
							} else if (child.userData.type === 'heightfield') {
								// child.visible = true
								let scale = 1
								let height = 10
								let width = 10
								if (child.userData.hasOwnProperty('scale')) scale = child.userData.scale
								if (child.userData.hasOwnProperty('visible')) child.visible = child.userData.visible
								if (child.userData.hasOwnProperty('height')) height = child.userData.height
								if (child.userData.hasOwnProperty('width')) width = child.userData.width
								const position: THREE.Vector3 = child.position.clone()
								const rotation: THREE.Euler = child.rotation.clone()
								position.x += gltf.scene.position.x
								position.y += gltf.scene.position.y
								position.z += gltf.scene.position.z
								rotation.x += gltf.scene.rotation.x
								rotation.y += gltf.scene.rotation.y
								rotation.z += gltf.scene.rotation.z
								const quaternion = new THREE.Quaternion().setFromEuler(rotation)
								let phys = new HeightMapCollider(child, {
									scale: scale,
									position: Utility.cannonVector(position),
									quaternion: Utility.cannonQuat(quaternion),
									height: height,
									width: width,
								})
								this.addWorldObject(phys.body)

								if (optimize !== null && optimize === 'chunk') {
									const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
									const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
									if (this.chunks[x] === undefined) this.chunks[x] = {}
									if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
									this.chunks[x][y].push({
										collider: phys,
										is_inside: true,
									})
								}
							}
						}
					} else if (child.userData.data === 'physics_instance') {
						let optimize = null
						if (child.userData.hasOwnProperty('optimize')) {
							optimize = child.userData.optimize
						}
						if (child.userData.hasOwnProperty('type')) {
							child.visible = false
							if (child.userData.type === 'box') {
								let mass = 0
								let scale_times = 1
								if (child.userData.hasOwnProperty('mass')) {
									mass = child.userData.mass
								}
								if (child.userData.hasOwnProperty('force_scale')) {
									if (child.userData.force_scale.hasOwnProperty('times')) {
										scale_times = Number(child.userData.force_scale.times)
									}
								}
								const entI = child as THREE.InstancedMesh
								const pos = new THREE.Vector3()
								const scale = new THREE.Vector3()
								const quat = new THREE.Quaternion()
								const matrix = new THREE.Matrix4()
								for (let i = 0; i < entI.count; i++) {
									entI.getMatrixAt(i, matrix)
									matrix.decompose(pos, quat, scale)

									let phys = new BoxCollider({
										size: new THREE.Vector3(
											(child.scale.x * scale_times * scale.x) / 2,
											(child.scale.y * scale_times * scale.y) / 2,
											(child.scale.z * scale_times * scale.z) / 2
										),
										mass: mass,
									})
									// pos.add(child.position)
									const position: THREE.Vector3 = child.position.clone()
									const rotation: THREE.Euler = new THREE.Euler().setFromQuaternion(quat)
									position.x += gltf.scene.position.x
									position.y += gltf.scene.position.y
									position.z += gltf.scene.position.z
									rotation.x += gltf.scene.rotation.x
									rotation.y += gltf.scene.rotation.y
									rotation.z += gltf.scene.rotation.z
									const quaternion = new THREE.Quaternion().setFromEuler(rotation)
									phys.body.position.copy(
										Utility.cannonVector(pos.add(position).multiplyScalar(scale_times))
									)
									phys.body.quaternion.copy(Utility.cannonQuat(quaternion))
									phys.body.updateAABB()

									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask = ~CollisionGroups.TrimeshColliders
										// shape.collisionFilterMask = CollisionGroups.Default | CollisionGroups.Characters | CollisionGroups.TrimeshColliders
										// shape.collisionFilterGroup = CollisionGroups.Default
									})
									this.addWorldObject(phys.body)

									if (optimize !== null && optimize === 'chunk') {
										const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
										const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
										if (this.chunks[x] === undefined) this.chunks[x] = {}
										if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										})
									}
								}
							} else if (child.userData.type === 'trimesh') {
								let scale_times = 1
								if (child.userData.hasOwnProperty('force_scale')) {
									if (child.userData.force_scale.hasOwnProperty('times')) {
										scale_times = Number(child.userData.force_scale.times)
									}
								}
								const entI = child as THREE.InstancedMesh
								const pos = new THREE.Vector3()
								const scale = new THREE.Vector3()
								const quat = new THREE.Quaternion()
								const matrix = new THREE.Matrix4()
								for (let i = 0; i < entI.count; i++) {
									entI.getMatrixAt(i, matrix)
									matrix.decompose(pos, quat, scale)
									let phys = new TrimeshCollider(child, {})
									// pos.add(child.position)
									const position: THREE.Vector3 = child.position.clone()
									const rotation: THREE.Euler = new THREE.Euler().setFromQuaternion(quat)
									position.x += gltf.scene.position.x
									position.y += gltf.scene.position.y
									position.z += gltf.scene.position.z
									rotation.x += gltf.scene.rotation.x
									rotation.y += gltf.scene.rotation.y
									rotation.z += gltf.scene.rotation.z
									const quaternion = new THREE.Quaternion().setFromEuler(rotation)
									phys.body.position.copy(
										Utility.cannonVector(pos.add(position).multiplyScalar(scale_times))
									)
									phys.body.quaternion.copy(Utility.cannonQuat(quaternion))
									phys.body.updateAABB()
									phys.body.shapes.forEach((shape) => {
										shape.collisionFilterMask =
											CollisionGroups.Default |
											CollisionGroups.Characters |
											CollisionGroups.TrimeshColliders
										// shape.collisionFilterGroup = CollisionGroups.TrimeshColliders
									})
									this.addWorldObject(phys.body)

									if (optimize !== null && optimize === 'chunk') {
										const x = Math.round(phys.body.position.x / this.terrain.CHUNK_SIZE)
										const y = Math.round(phys.body.position.z / this.terrain.CHUNK_SIZE)
										if (this.chunks[x] === undefined) this.chunks[x] = {}
										if (this.chunks[x][y] === undefined) this.chunks[x][y] = []
										this.chunks[x][y].push({
											collider: phys,
											is_inside: true,
										})
									}
								}
							}
						}
					} else if (child.userData.data === 'path') {
						this.paths.push(new Path(child))
					} else if (child.userData.data === 'scenario') {
						this.scenarios.push(
							new Scenario(sub_name, child, this, gltf.scene.position, gltf.scene.rotation)
						)
					} else if (child.userData.data === 'portal') {
						let col: number = ((child as THREE.Mesh).material as THREE.MeshBasicMaterial).color.getHex()
						child.visible = false
						const portal = new Portal(col, null)
						if (child.userData.hasOwnProperty('name')) {
							portal.name = child.userData.name
						}
						if (child.userData.hasOwnProperty('linked_portal')) {
							portal.link_name = child.userData.linked_portal
						}

						const position: THREE.Vector3 = child.position.clone()
						const rotation: THREE.Euler = child.rotation.clone()
						position.x += gltf.scene.position.x
						position.y += gltf.scene.position.y
						position.z += gltf.scene.position.z
						rotation.x += gltf.scene.rotation.x
						rotation.y += gltf.scene.rotation.y
						rotation.z += gltf.scene.rotation.z
						const quaternion = new THREE.Quaternion().setFromEuler(rotation)

						portal.mesh.position.copy(position)
						portal.mesh.quaternion.copy(quaternion)
						this.addSceneObject(portal.mesh)

						if (this.player !== null) portal.view_camera = this.player.cameraOperator.camera
						// const helper = new THREE.CameraHelper(portal.camera)
						// this.addSceneObject(helper)
						this.portals.push(portal)
					}
				}
			}
		})

		// this.linkPortals()

		this.addSceneObject(gltf.scene)
		// let boundingBox = new THREE.Box3().setFromObject(gltf.scene, true)
		// boundingBox.getSize(this.boxSize)

		// let defaultScenarioID: string | null = null
		// for (const scenario of this.scenarios) {
		// 	if (scenario.default) {
		// 		defaultScenarioID = scenario.name
		// 		break
		// 	}
		// }
		// if (isLaunch) if (defaultScenarioID !== null) this.launchScenario(defaultScenarioID, false)
	}

	private linkPortals(): void {
		for (let i = 0; i < this.portals.length; i++) {
			if (this.portals[i].name === null) continue
			for (let j = 0; j < this.portals.length; j++) {
				if (this.portals[j].link_name === null) continue
				if (this.portals[i].name == this.portals[j].link_name) {
					// console.log('link', this.portals[i].name, this.portals[j].name)
					this.portals[i].linkedPortal = this.portals[j]
				}
			}
		}
	}

	public launchScenario(scenarioID: string | null, isCallback: boolean): void {
		if (scenarioID === null) return
		if (isCallback) {
			if (this.launchScenarioCallback !== null) {
				this.launchScenarioCallback(scenarioID)
			}
		} else {
			this.lastScenarioID = scenarioID
			this.clearEntities(false)

			// Launch default
			// console.log('scenarioID: ', scenarioID)
			for (const scenario of this.scenarios) {
				// console.log('scenario.name: ', scenario.name, scenario.spawnAlways)
				if (scenario.name === scenarioID || scenario.spawnAlways) {
					scenario.launch(this)

					if (this.isClient) {
						Object.keys(this.users).forEach((sID) => {
							if (this.users[sID] !== undefined) {
								this.users[sID].inputManager.onKeyDown({ code: 'w' } as KeyboardEvent)
								this.users[sID].inputManager.update(
									this.physicsFrameTime * this.settings.Time_Scale,
									this.physicsFrameTime
								)
								this.users[sID].inputManager.onKeyUp({ code: 'w' } as KeyboardEvent)
								this.users[sID].inputManager.update(
									this.physicsFrameTime * this.settings.Time_Scale,
									this.physicsFrameTime
								)
							}
						})
					}
				}
			}

			const chunk_pos = this.terrain.getFollowChunkRad(this.terrain.getFollowChunk(this.terrain.followObject))
			if (chunk_pos.length > 0) {
				if (this.terrain !== null) {
					Object.keys(this.chunks).forEach((x) => {
						Object.keys(this.chunks[Number(x)]).forEach((y) => {
							this.chunks[Number(x)][Number(y)].forEach((chunk) => {
								if (chunk.is_inside) {
									this.removeWorldObject(chunk.collider.body)
									chunk.is_inside = false
								}
							})
						})
					})

					for (let i = 0; i < chunk_pos.length; i++) {
						if (this.chunks[chunk_pos[i].x] === undefined) this.chunks[chunk_pos[i].x] = {}
						if (this.chunks[chunk_pos[i].x][chunk_pos[i].y] === undefined)
							this.chunks[chunk_pos[i].x][chunk_pos[i].y] = []
						this.chunks[chunk_pos[i].x][chunk_pos[i].y].forEach((chunk) => {
							if (!chunk.is_inside) {
								chunk.is_inside = true
								this.addWorldObject(chunk.collider.body)
							}
						})
					}
				}
			}
		}
	}

	public restartScenario(): void {
		if (this.lastScenarioID !== null) {
			if (this.isClient) document.exitPointerLock()
			this.launchScenario(this.lastScenarioID, false)
		} else {
			console.warn("Can't restart scenario. Last scenarioID is undefined.")
		}
	}

	public clearEntities(isClean: boolean): void {
		for (let i = 0; i < this.characters.length; i++) {
			this.remove(this.characters[i])
			i--
		}

		for (let i = 0; i < this.vehicles.length; i++) {
			this.remove(this.vehicles[i])
			i--
		}

		for (let i = 0; i < this.trains.length; i++) {
			this.remove(this.trains[i])
			i--
		}

		for (let i = 0; i < this.shapes.length; i++) {
			this.remove(this.shapes[i])
			i--
		}

		for (let i = 0; i < this.scenarios.length; i++) {
			const raceContent = this.scenarios[i].raceContent
			if (raceContent !== null) {
				this.remove(raceContent)
			}
		}

		if (isClean) {
			for (let i = 0; i < this.scenarios.length; i++) {
				for (let j = 0; j < this.scenarios[i].spawnPoints.length; j++) {
					_.pull(this.scenarios[i].spawnPoints, this.scenarios[i].spawnPoints[j])
					j--
				}
				this.scenarios[i].spawnPoints = []
				_.pull(this.scenarios, this.scenarios[i])
				i--
			}

			for (let i = 0; i < this.waters.length; i++) {
				this.remove(this.waters[i])
				i--
			}

			for (let i = 0; i < this.clientEntity.length; i++) {
				this.remove(this.clientEntity[i])
			}
			this.characters = []
			this.vehicles = []
			this.trains = []
			this.shapes = []
			this.portals = []
			this.chunks = []
			this.clientEntity = []
			this.waters = []
			this.scenarios = []
		}
	}

	public update() {
		if (!this.isClient && this.worldId === null) return
		if (!this.isClient) {
			let count = 0

			Object.keys(this.users).forEach((sID) => {
				if (this.users[sID] !== undefined) count++
			})

			if (count === 0) {
				if (this.runner !== null) {
					clearInterval(this.runner)
					console.log(`Stopping: ${this.worldId}`)
				}
				this.runner = null
			}
		}

		this.requestDelta = this.worldClock.getDelta()

		let unscaledTimeStep = this.requestDelta + this.logicDelta
		let timeStep = unscaledTimeStep * this.settings.Time_Scale
		timeStep = Math.min(timeStep, 1 / 30)

		{
			// console.log(this.portals.length)
			this.portals.forEach((portal) => {
				// portal.update(timeStep, unscaledTimeStep)
				portal.updatePortalNormal()
				this.characters.forEach((char) => {
					char.portal_cooldown = portal.checkPortal(char.portal_previousSides, char, char.portal_cooldown)
					if (char.portal_cooldown > 0) char.portal_cooldown -= timeStep
				})
				this.vehicles.forEach((vehi) => {
					vehi.portal_cooldown = portal.checkPortal(vehi.portal_previousSides, vehi, vehi.portal_cooldown)
					if (vehi.portal_cooldown > 0) vehi.portal_cooldown -= timeStep
				})
				this.shapes.forEach((shape) => {
					if (shape.phys !== null) {
						shape.portal_cooldown = portal.checkPortal(
							shape.portal_previousSides,
							shape,
							shape.portal_cooldown
						)
						if (shape.portal_cooldown > 0) shape.portal_cooldown -= timeStep
					}
				})
				portal.updatePortalCamera(portal.view_camera)
			})
		}

		if (this.settings.Debug_Physics_Engine || !this.isClient || (this.isClient && this.worldId === null))
			this.updatePhysics(timeStep, unscaledTimeStep)
		// Update registred objects
		if (!this.isClient || (this.isClient && this.worldId == null)) {
			this.updatables.forEach((entity) => {
				if (
					'entityType' in entity &&
					['water', 'grass', 'ocean'].includes((entity as IWorldEntity).entityType)
				) {
					if (this.settings.Textures) entity.update(timeStep, unscaledTimeStep)
				} else {
					entity.update(timeStep, unscaledTimeStep)
				}
			})

			// Sun Update
			if (this.settings.SyncSun) {
				// if (this.worldId !== null) {
				this.sunConf.elevation += Math.sign(this.sunConf.azimuth) * this.timeScaleTarget * 0.005
				if (this.sunConf.elevation >= 90 || this.sunConf.elevation <= -90) {
					this.sunConf.azimuth = -this.sunConf.azimuth
				}
				// }
				this.settings.UnrealBloom_threshold = this.sunConf.elevation < -5 ? 0.6 : 1.0
				this.settings.UnrealBloom_strength = this.sunConf.elevation < -5 ? 0.2 : 0.0
			}
		} else {
			this.characters.forEach((char) => {
				char.charState.update(timeStep)
				if (char.mixer !== null) char.mixer.update(timeStep)
			})
			this.vehicles.forEach((vehi) => {
				vehi.update(timeStep)
			})
			this.trains.forEach((train) => {
				train.update(timeStep)
			})
			this.shapes.forEach((shape) => {
				shape.update(timeStep, unscaledTimeStep)
			})
			if (this.player !== null && !this.settings.SyncInputs) {
				this.player.inputManager.update(timeStep, unscaledTimeStep)
				this.player.cameraOperator.update(timeStep, unscaledTimeStep)
			}
			this.clientEntity.forEach((entity) => {
				entity.update(timeStep, unscaledTimeStep)
			})
		}
		// if (this.mapMixer !== null) this.mapMixer.update(timeStep)
		if (this.lastMapID !== null && this.maps[this.lastMapID] !== undefined) {
			Object.keys(this.maps[this.lastMapID].map_data).forEach((subName) => {
				const mixer = this.maps[this.lastMapID as string].map_data[subName].mapMixer
				if (mixer !== null) mixer.update(timeStep)
			})
		}

		// Lerp time scale
		this.settings.Time_Scale = THREE.MathUtils.lerp(this.settings.Time_Scale, this.timeScaleTarget, 0.2)

		// Measuring logic time
		this.logicDelta = this.worldClock.getDelta()

		// Frame limiting
		let interval = 1 / 60
		this.sinceLastFrame += this.requestDelta + this.logicDelta
		this.sinceLastFrame %= interval

		if (this.updatePhysicsCallback !== null) this.updatePhysicsCallback(this.worldId)
	}

	private updatePhysics(timeStep: number, unscaledTimeStep: number) {
		const chunk_pos = this.terrain.getFollowChunkRad(this.terrain.getFollowChunk(this.terrain.followObject))
		// let change_update: THREE.Vector2[] = []
		if (chunk_pos.length > 0) {
			if (this.terrain !== null) {
				/* if (this.terrain !== null) {
					Object.keys(this.chunks).forEach((x) => {
						Object.keys(this.chunks[Number(x)]).forEach((y) => {
							this.chunks[Number(x)][Number(y)].forEach((chunk) => {
								if (chunk.is_inside) {
									this.removeWorldObject(chunk.collider.body)
									chunk.is_inside = false
								}
							})
						})
					})

					for (let i = 0; i < chunk_pos.length; i++) {
						if (this.chunks[chunk_pos[i].x] === undefined) this.chunks[chunk_pos[i].x] = {}
						if (this.chunks[chunk_pos[i].x][chunk_pos[i].y] === undefined)
							this.chunks[chunk_pos[i].x][chunk_pos[i].y] = []
						this.chunks[chunk_pos[i].x][chunk_pos[i].y].forEach((chunk) => {
							if (!chunk.is_inside) {
								chunk.is_inside = true
								this.addWorldObject(chunk.collider.body)
							}
						})
					}
				} */

				const key = (v: THREE.Vector2) => `${v.x},${v.y}`

				const oldSet = new Set(this.last_chunk_pos.map(key))
				const newSet = new Set(chunk_pos.map(key))

				const added = chunk_pos.filter((p) => !oldSet.has(key(p)))
				const removed = this.last_chunk_pos.filter((p) => !newSet.has(key(p)))

				const setChunkActive = (pos: THREE.Vector2, active: boolean) => {
					this.chunks[pos.x]?.[pos.y]?.forEach((chunk) => {
						if (chunk.is_inside !== active) {
							chunk.is_inside = active

							if (active) this.addWorldObject(chunk.collider.body)
							else this.removeWorldObject(chunk.collider.body)
						}
					})
				}

				added.forEach((pos) => setChunkActive(pos, true))
				removed.forEach((pos) => setChunkActive(pos, false))
			}
		}

		if (this.doPhysics) {
			this.world.step(this.physicsFrameTime, timeStep)
		}

		this.characters.forEach((char) => {
			if (this.isOutOfBounds(char.characterCapsule.body.position)) {
				this.outOfBoundsRespawn(char.characterCapsule.body)
			}
		})

		this.vehicles.forEach((vehicle) => {
			if (this.isOutOfBounds(vehicle.rayCastVehicle.chassisBody.position)) {
				let worldPos = new THREE.Vector3()
				if (vehicle.spawnPoint !== null) vehicle.spawnPoint.getWorldPosition(worldPos)
				worldPos.y += 1
				this.outOfBoundsRespawn(vehicle.rayCastVehicle.chassisBody, Utility.cannonVector(worldPos))
			}
		})

		this.trains.forEach((train) => {
			if (this.isOutOfBounds(train.collision.position)) {
				let worldPos = new THREE.Vector3()
				if (train.spawnPoint !== null) train.spawnPoint.getWorldPosition(worldPos)
				worldPos.y += 1
				this.outOfBoundsRespawnTrain(train, Utility.cannonVector(worldPos))
			}
		})

		this.shapes.forEach((shape) => {
			if (shape.phys !== null) {
				if (this.isOutOfBounds(shape.phys.body.position)) {
					this.outOfBoundsRespawn(shape.phys.body)
				}
			}
		})

		this.terrain.update()
		// console.log('chunks:', this.chunks.length)
		// this.last_chunk_pos = change_update
		this.last_chunk_pos = chunk_pos
	}
}
