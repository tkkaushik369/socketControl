import * as THREE from 'three'
import { WorldBase, Speaker, MapConfigType } from '@World'
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import { JSDOM } from 'jsdom'
import fs from 'node:fs'
import path from 'node:path'
import { Worker } from 'node:worker_threads'
// import progress  from 'progress-stream'

// class NodeFileReader {
// 	result: ArrayBuffer | string | null = null
// 	onload: ((event: { target: NodeFileReader }) => void) | null = null
// 	onerror: ((error: unknown) => void) | null = null
// 	onloadend: ((event: { target: NodeFileReader }) => void) | null = null

// 	readAsArrayBuffer(blob: Blob): void {
// 		blob.arrayBuffer()
// 			.then((buffer: ArrayBuffer) => {
// 				this.result = buffer

// 				this.onload?.({
// 					target: this,
// 				})

// 				this.onloadend?.({
// 					target: this,
// 				})
// 			})
// 			.catch((error: unknown) => {
// 				this.onerror?.(error)
// 			})
// 	}

// 	readAsDataURL(blob: Blob): void {
// 		blob.arrayBuffer()
// 			.then((buffer: ArrayBuffer) => {
// 				const base64 = Buffer.from(buffer).toString('base64')
// 				const mimeType = blob.type || 'application/octet-stream'

// 				this.result = `data:${mimeType};base64,${base64}`

// 				this.onload?.({
// 					target: this,
// 				})

// 				this.onloadend?.({
// 					target: this,
// 				})
// 			})
// 			.catch((error: unknown) => {
// 				this.onerror?.(error)
// 			})
// 	}
// }

// globalThis.FileReader = NodeFileReader as unknown as typeof FileReader
globalThis.self = globalThis as any


export class WorldServer extends WorldBase {
	private modelCache: { [id: string]: any } = {}

	constructor(maps: MapConfigType[], baseRootPath: string, updatePhysicsCallback: Function | null = null) {
		super(maps, baseRootPath)

		// bind function
		this.readJSON = this.readJSON.bind(this)
		this.getGLTF = this.getGLTF.bind(this)
		this.getJSON = this.getJSON.bind(this)
		this.loadScene = this.loadScene.bind(this)
		this.CreateWorker = this.CreateWorker.bind(this)

		// init
		this.updatePhysicsCallback = updatePhysicsCallback
	}

	private readJSON(/* resPath: string */) {
		if (typeof window === 'undefined') {
			const dom = new JSDOM()
			;(global as any).window = dom.window
			;(global as any).document = dom.window.document
			;(global as any).HTMLImageElement = Object
		}

		// return fs.readFileSync(resPath, 'utf8')
	}

	public getGLTF(path: string, callback: Function) {
		const resPath = super.getGLTF(path, callback)
		let trackerEntry = this.loadingManager.addLoadingEntry(path)
		const self = this
		const loader = new GLTFLoader()
		const load_gltf_model = (callback_route: Function) => {
			const data = fs.readFileSync(resPath)

			// Convert Node Buffer to ArrayBuffer
			const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)

			loader.parse(
				arrayBuffer,
				'',
				(gltf) => {
					callback_route(gltf)
					this.loadingManager.doneLoading(trackerEntry)
				},
				(error) => {
					console.error(error)
				}
			)

			// loader.load(
			// 	resPath,
			// 	(gltf: GLTF) => {
			// 		callback_route(gltf)
			// 		this.loadingManager.doneLoading(trackerEntry)
			// 	},
			// 	(xhr) => {
			// 		if (xhr.lengthComputable) {
			// 			this.loadingManager.dispatchEvent(
			// 				new CustomEvent('loading_progress', {
			// 					detail: { progress: xhr.loaded / xhr.total, name: path },
			// 				})
			// 			)
			// 			trackerEntry.progress = xhr.loaded / xhr.total
			// 		}
			// 	},
			// 	(error) => {
			// 		console.error(error)
			// 	}
			// )
		}

		if (this.modelCache[resPath] !== undefined) {
			load_gltf_model((gltf: GLTF) => {
				const exporter = new GLTFExporter()
				exporter.parse(
					gltf.scene as any,
					(gltfBuffer) => {
						const blob = new Blob([gltfBuffer as any], { type: 'model/gltf-binary' })
						const reader = new FileReader()
						reader.readAsDataURL(blob)
						reader.onloadend = function () {
							const base64data = reader.result
							try {
								self.modelCache[resPath] !== base64data
							} catch (e) {
								console.error('Storage limit exceeded! Use IndexedDB instead.')
							}
						}
					},
					(error) => {
						console.error(error)
					},
					{ binary: true, animations: gltf.animations, trs: false }
				)
				callback(gltf)
			})
		} else {
			load_gltf_model((gltf: GLTF) => {
				callback(gltf)
			})
		}

		// if (this.modelCache[resPath] !== undefined) {
		// 	const jsonObj = JSON.parse(this.modelCache[resPath])
		// 	const loader = new THREE.ObjectLoader()
		// 	const model = loader.parse(jsonObj) as any
		// 	callback({ scene: model, animations: model.animations })
		// 	this.loadingManager.doneLoading(trackerEntry)
		// 	return resPath
		// }

		// /* const data: string =  */ this.readJSON(/* resPath */)
		// fs.readFileSync(resPath, 'utf8')
		// fs.readFile(resPath, 'utf8', (err, data) => {
		// 	const jsonObj = JSON.parse(data)
		// 	this.modelCache[resPath] = data
		// 	const loader = new THREE.ObjectLoader()
		// 	const model = loader.parse(jsonObj) as any
		// 	callback({ scene: model, animations: model.animations })
		// 	this.loadingManager.doneLoading(trackerEntry)
		// })
		return resPath
	}

	public getJSON(path: string, callback: Function) {
		const resPath = super.getJSON(path, callback)
		let trackerEntry = this.loadingManager.addLoadingEntry(path)
		/* const data = */ this.readJSON(/* resPath.path */)
		fs.readFile(resPath.path, 'utf8', (err, data) => {
			callback(JSON.parse(data))
			this.loadingManager.doneLoading(trackerEntry)
		})
		return resPath
		// return JSON.parse(data)
	}

	public loadScene(gltf: any, sub_name: string /* isLaunmch: boolean = true */): void {
		super.loadScene(gltf, sub_name)
		// this.add(new Speaker())
	}

	public CreateWorker(msgFunc: Function) {
		// super.sendWorker(msg)
		console.log('baseRootPath', this.baseRootPath)
		const worker = new Worker(path.join(this.baseRootPath, '@WorldServer/WorkerServer.js'))
		worker.on('error', (err: any) => {
			console.log(`Worker Error: ${err}`)
		})
		worker.on('exit', (code) => {
			console.log(`exit code: ${code}`)
		})
		worker.on('message', (msg: any) => {
			// console.log(`World: ${msg}`)
			msgFunc(msg)
		})
		// console.log(`WorldServerSend: ${msg}`)
		// worker.on('message', (rmsg: any) => this.fromWorker(rmsg))
		// worker.postMessage(msg)
		return worker
	}
}
