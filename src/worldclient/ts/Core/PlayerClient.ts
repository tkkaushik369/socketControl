import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { Player, PlayerAttachmentType, AttachModels } from '@World'

export class PlayerClient extends Player {
	isMe: boolean

	constructor(sID: string, camera: THREE.PerspectiveCamera, domElement: HTMLElement | null, isMe: boolean) {
		super(sID, camera, domElement)

		// bind functions
		this.setUID = this.setUID.bind(this)

		// init
		this.isMe = isMe
	}

	public setUID(uID: string) {
		super.setUID(uID)
		console.log(this.world)
		// if (this.world === null) return
		// const lod = new THREE.LOD();
		const label_name = uID + (this.isMe ? ' (YOU)' : '')
		{
			const labelDiv = document.createElement('div')
			labelDiv.className = 'label' + (this.isMe ? ' me' : '')
			labelDiv.textContent = label_name

			const label = new CSS2DObject(labelDiv)
			label.position.set(0, 1.2, 0)
			// lod.addLevel(label, 5)

			this.attachments.push({ obj: label, addTo: PlayerAttachmentType.AddToCharacter })
		}

		// this.attachments.push({ obj: AttachModels.makeLabel(label_name), addTo: PlayerAttachmentType.AddToCharacter })

		/* {
			const labelDiv = document.createElement('div')
			labelDiv.className = 'label far' + (this.isMe ? ' me' : '')
			labelDiv.textContent = label_name
			const label = new CSS2DObject(labelDiv)
			label.position.set(0, 1.2, 0)
			lod.addLevel(label, 50)
		}

		this.attachments.push({ obj: lod, addTo: PlayerAttachmentType.AddToCharacter }) */
	}
}
