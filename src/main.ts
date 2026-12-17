import * as T from 'three'
const renderer = new T.WebGLRenderer({antialias: true})
renderer.setSize(480,540)
document.getElementById('game')!.append(renderer.domElement)
const scene = new T.Scene()
const camera = new T.OrthographicCamera(-2,2,2.25,-2.25,0.1,20)
camera.position.set(2,3,5)
camera.lookAt(0,0,0)
const gem = new T.Mesh(new T.OctahedronGeometry(1.1),new T.MeshNormalMaterial({flatShading:true}))
scene.add(gem)
renderer.render(scene,camera)
document.body.dataset.ready = 'true'
