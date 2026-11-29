import * as THREE from 'three'
import * as GeometryUtils from 'three/examples/jsm/utils/GeometryUtils.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
// import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader'
// import { Character } from '@World/Characters/Character'
// import { Idle } from '@World/Characters/CharacterStates/_CharacterStateLibrary'

// mute color => console.log((75).toString(16), (170).toString(16))

export class AttachModels {
	public static makeCamera() {
		const group = new THREE.Group()
		{
			const camera = new THREE.Mesh(
				new THREE.BoxGeometry(1.6, 1, 0.4),
				new THREE.MeshBasicMaterial({ color: 0x888888, wireframe: false })
			)
			group.add(camera)

			const lens = new THREE.Mesh(
				new THREE.CylinderGeometry(0.4, 0.4, 0.2, 10, 1),
				new THREE.MeshBasicMaterial({ color: 0x2a2a2a, wireframe: false })
			)
			lens.rotateX(Math.PI / 2)
			lens.position.z = -0.3
			group.add(lens)

			let scale = 0.3
			group.scale.set(scale, scale, scale)
		}
		return group
	}

	public static makePointHighlight(scale: number = 1) {
		const group = new THREE.Group()
		{
			const geometry = new THREE.CircleGeometry(0.5, 24)
			const edges = new THREE.EdgesGeometry(geometry)

			const lineX = new THREE.LineSegments(
				edges,
				new THREE.LineDashedMaterial({ color: 0x00ffff, linewidth: 2, dashSize: 0.12, gapSize: 0.04 })
			)
			lineX.computeLineDistances()
			lineX.rotateY(Math.PI / 2)
			group.add(lineX)

			const lineY = new THREE.LineSegments(
				edges,
				new THREE.LineDashedMaterial({ color: 0xff00ff, linewidth: 2, dashSize: 0.12, gapSize: 0.04 })
			)
			lineY.computeLineDistances()
			lineY.rotateX(Math.PI / 2)
			group.add(lineY)

			const lineZ = new THREE.LineSegments(
				edges,
				new THREE.LineDashedMaterial({ color: 0xffff00, linewidth: 2, dashSize: 0.12, gapSize: 0.04 })
			)
			lineZ.computeLineDistances()
			group.add(lineZ)

			const sphereMesh = new THREE.Mesh(
				new THREE.SphereGeometry(0.2),
				new THREE.MeshBasicMaterial({ color: 0xcccccc })
			)
			group.add(sphereMesh)

			if (false) {
				const geometry = new LineGeometry()
				if (edges.parameters.geometry !== null)
					geometry.setPositions([...(edges.parameters.geometry as THREE.BufferGeometry).attributes.position.array])
				else geometry.setPositions([...geometry.attributes.position.array])

				let matLine = new LineMaterial({
					color: 0xffffff,
					linewidth: 5, // in world units with size attenuation, pixels otherwise
					vertexColors: false,
					dashSize: 0.12,
					gapSize: 0.04,
					dashed: true,
					alphaToCoverage: true,
				})

				let line = new Line2(geometry, matLine)
				line.computeLineDistances()
				line.scale.set(1, 1, 1)
				group.add(line)
			}
		}
		group.scale.set(scale, scale, scale)
		group.userData = {
			name: 'pointHelper',
		}
		return group
	}

	public static makePoint() {
		const geometry = new THREE.BufferGeometry()
		const vertices = []
		vertices.push(0, 0, 0)
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))

		const particles = new THREE.Points(
			geometry,
			new THREE.PointsMaterial({
				color: 0xcccccc,
				size: 10,
				sizeAttenuation: false,
				depthTest: false,
			})
		)

		return particles
	}

	public static makeLabel(name: string) {
		const loader = new FontLoader();

		const geometry1 = new TextGeometry(name);

		const material = new THREE.MeshBasicMaterial({
			color: 0xffffff,
		});

		const label = new THREE.Mesh(geometry1, material);
		const font_size = 1;

		loader.load(
			"../client/fonts/helvetiker_regular.typeface.json",
			function (font) {
				const temp_geo = label.geometry;
				const geometry1 = new TextGeometry(name, {
					font,
					size: font_size,
					depth: 0,
					curveSegments: 8,
				});
				label.geometry = geometry1;
				temp_geo.dispose();
				console.log("Font loaded:", font);
			},
		);

		const label_grp = new THREE.Group();
		label_grp.add(label);
		label.position.set(-((name.length / 2) * font_size), 2, 0);
		return label_grp;
	}
}
