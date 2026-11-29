import * as THREE from 'three'

export type SceneType = {
	scene: THREE.Scene
	animations: any[]
}
export type MeshType = {
	scene: THREE.Mesh
	animations: any[]
}

export abstract class BaseScene {
	protected scene: THREE.Scene
	protected sceneAnimations: any[]

	protected car: THREE.Mesh
	protected carAnimations: any[]

	protected heli: THREE.Mesh
	protected heliAnimations: any[]

	protected airplane: THREE.Mesh
	protected airplaneAnimations: any[]

	protected train: THREE.Mesh
	protected trainAnimations: any[]

	constructor() {
		// bind function
		this.updateMatrix = this.updateMatrix.bind(this)
		this.getScene = this.getScene.bind(this)
		this.getVehicle = this.getVehicle.bind(this)

		this.scene = new THREE.Scene()
		this.sceneAnimations = []

		this.car = new THREE.Mesh()
		this.carAnimations = []

		this.heli = new THREE.Mesh()
		this.heliAnimations = []

		this.airplane = new THREE.Mesh()
		this.airplaneAnimations = []

		this.train = new THREE.Mesh()
		this.trainAnimations = []
	}

	protected updateMatrix(three_obj: any) {
		three_obj.traverse((obj: any) => {
			obj.updateMatrix()
			obj.updateMatrixWorld(true)
		})
		three_obj.updateMatrix()
		three_obj.updateMatrixWorld(true)
	}

	getScene(): SceneType {
		this.updateMatrix(this.scene)
		const data = {
			scene: this.scene,
			animations: this.sceneAnimations,
		}
		return data
	}

	getVehicle(type: string, subtype: string | null = null): MeshType {
		switch (type) {
			case 'car': {
				this.updateMatrix(this.car)
				switch (subtype) {
					case 'car_test':
						return { scene: this.car, animations: this.carAnimations }
					default:
						return { scene: this.car, animations: this.carAnimations }
				}
			}
			case 'heli': {
				this.updateMatrix(this.heli)
				switch (subtype) {
					case 'heli_test':
						return { scene: this.heli, animations: this.heliAnimations }
					default:
						return { scene: this.heli, animations: this.heliAnimations }
				}
			}
			case 'airplane': {
				this.updateMatrix(this.airplane)
				switch (subtype) {
					case 'airplane_test':
						return { scene: this.airplane, animations: this.airplaneAnimations }
					default:
						return { scene: this.airplane, animations: this.airplaneAnimations }
				}
			}
			case 'train': {
				this.updateMatrix(this.train)
				switch (subtype) {
					case 'train_test':
						return { scene: this.train, animations: this.trainAnimations }
					default:
						return { scene: this.train, animations: this.trainAnimations }
				}
			}
			default:
				this.updateMatrix(this.car)
				return { scene: this.car, animations: this.carAnimations }
		}
	}
}
