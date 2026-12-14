import * as THREE from './vendor/three.module.js';
import CSG from './vendor/csg.js';
export const CURVED_TYPES=['cylinder','cone','sphere','ellipsoid','elliptic-cylinder','frustum','tube','hemisphere'];
export const PRIMITIVE_TYPES=[...CURVED_TYPES,'tri-prism','hex-prism'];
export const ROUND_XY=['cylinder','cone','frustum','tube','hemisphere'];
export function primitiveSize(type,size){const s=[...size];if(type==='sphere')s[1]=s[2]=s[0];else if(ROUND_XY.includes(type)){s[1]=s[0];if(type==='hemisphere')s[2]=Math.ceil(s[0]/2);}return s;}
function fromGeometry(g,smoothTest){const pos=g.attributes.position,norm=g.attributes.normal,ind=g.index,polys=[],count=ind?ind.count:pos.count;for(let i=0;i<count;i+=3){const ids=[0,1,2].map(j=>ind?ind.getX(i+j):i+j),ps=ids.map(j=>new THREE.Vector3().fromBufferAttribute(pos,j)),n=ps[1].clone().sub(ps[0]).cross(ps[2].clone().sub(ps[0]));if(n.lengthSq()<1e-12)continue;const smooth=smoothTest(ids,n.normalize());polys.push(new CSG.Polygon(ids.map((j,k)=>new CSG.Vertex(new CSG.Vector(ps[k]),new CSG.Vector(smooth?new THREE.Vector3().fromBufferAttribute(norm,j):n))),{smooth}));}g.dispose();return CSG.fromPolygons(polys);}
function cylinder(l,w,h,topRatio=1,inner=false){const g=new THREE.CylinderGeometry(topRatio,1,h,48,1,false);g.rotateX(Math.PI/2);g.scale(l/2,w/2,1);g.translate(l/2,w/2,h/2);return fromGeometry(g,(ids,n)=>Math.abs(n.z)<.9999);}
export function primitiveSolid(shape,size){const [l,w,h]=size,t=shape.type;
 if(['cylinder','elliptic-cylinder','cone','frustum','tube'].includes(t)){const outer=cylinder(l,w,h,t==='cone'?0:t==='frustum'?shape.topRatio:1);if(t!=='tube')return outer;const ratio=shape.innerRatio,inner=cylinder(l*ratio,w*ratio,h);for(const poly of inner.polygons)for(const v of poly.vertices){v.pos.x+=(l-l*ratio)/2;v.pos.y+=(w-w*ratio)/2;}for(const poly of inner.polygons)poly.plane=CSG.Plane.fromPoints(poly.vertices[0].pos,poly.vertices[1].pos,poly.vertices[2].pos);return outer.subtract(inner);}
 if(t==='sphere'||t==='ellipsoid'||t==='hemisphere'){const half=t==='hemisphere',g=new THREE.SphereGeometry(1,32,16,0,Math.PI*2,0,half?Math.PI/2:Math.PI);g.rotateX(Math.PI/2);const height=half?l/2:h;g.scale(l/2,w/2,half?height:h/2);g.translate(l/2,w/2,half?0:h/2);const solid=fromGeometry(g,()=>true);if(half){const vertices=[];for(let i=0;i<32;i++){const a=-i/32*Math.PI*2;vertices.push(new CSG.Vertex(new CSG.Vector(l/2+l/2*Math.cos(a),w/2+w/2*Math.sin(a),0),new CSG.Vector(0,0,-1)));}solid.polygons.push(new CSG.Polygon(vertices,{smooth:false}));}return solid;}
 const points=t==='tri-prism'?[[0,0],[l,0],[l/2,w]]:[[0,w/2],[l/4,0],[l*3/4,0],[l,w/2],[l*3/4,w],[l/4,w]];
 const g=new THREE.ExtrudeGeometry(new THREE.Shape(points.map(p=>new THREE.Vector2(...p))),{depth:h,bevelEnabled:false,steps:1});return fromGeometry(g,()=>false);
}
const addLine=(out,a,b,visible=true)=>out.push({a,b,visible});
function ellipse(out,cx,cy,rx,ry,visible=true){for(let i=0;i<128;i++){const a=i/128*Math.PI*2,b=(i+1)/128*Math.PI*2;addLine(out,[cx+rx*Math.cos(a),cy+ry*Math.sin(a)],[cx+rx*Math.cos(b),cy+ry*Math.sin(b)],visible);}}
export function analyticProjections(meta){if(!meta)return null;const {type:t,size:[l,w,h],topRatio=.5,innerRatio=.5}=meta,views={front:[],top:[],left:[]};
 if(t==='sphere'||t==='ellipsoid'){ellipse(views.front,-l/2,-h/2,l/2,h/2);ellipse(views.top,-l/2,w/2,l/2,w/2);ellipse(views.left,w/2,-h/2,w/2,h/2);}
 else if(t==='hemisphere'){for(const [key,width]of [['front',l],['left',w]]){const offset=key==='front'?-width:0,out=views[key];for(let i=0;i<64;i++){const a=i/64*Math.PI,b=(i+1)/64*Math.PI;addLine(out,[offset+width/2+width/2*Math.cos(a),-h*Math.sin(a)],[offset+width/2+width/2*Math.cos(b),-h*Math.sin(b)]);}addLine(out,[offset,0],[offset+width,0]);}ellipse(views.top,-l/2,w/2,l/2,w/2);}
 else{
  for(const [key,width]of [['front',l],['left',w]]){const offset=key==='front'?-width:0,ratio=t==='cone'?0:t==='frustum'?topRatio:1,out=views[key],dx=width*(1-ratio)/2;addLine(out,[offset,0],[offset+width,0]);addLine(out,[offset+width,0],[offset+width-dx,-h]);if(ratio>0)addLine(out,[offset+width-dx,-h],[offset+dx,-h]);addLine(out,[offset+dx,-h],[offset,0]);if(t==='tube')for(const x of [offset+width*(1-innerRatio)/2,offset+width*(1+innerRatio)/2])addLine(out,[x,0],[x,-h],false);}
  ellipse(views.top,-l/2,w/2,l/2,w/2);if(t==='tube')ellipse(views.top,-l/2,w/2,l/2*innerRatio,w/2*innerRatio);if(t==='frustum')ellipse(views.top,-l/2,w/2,l/2*topRatio,w/2*topRatio);
 }
 return {d:{l,w,h},views,analytic:true};
}
export function primitiveThumbnail(type){if(!CURVED_TYPES.includes(type))return null;const grad='curve-'+type;let shape='';const body='fill="url(#'+grad+')" stroke="#849b6b" stroke-width="1"';
 if(type==='sphere'||type==='ellipsoid')shape=`<ellipse cx="80" cy="50" rx="${type==='sphere'?36:50}" ry="${type==='sphere'?36:27}" ${body}/>`;
 else if(type==='hemisphere')shape=`<path d="M32 66A48 48 0 0 1 128 66Q80 87 32 66" ${body}/><ellipse cx="80" cy="66" rx="48" ry="10" fill="#aebf93" stroke="#849b6b"/>`;
 else if(type==='cone')shape=`<path d="M80 12L123 78Q80 101 37 78Z" ${body}/><path d="M37 78Q80 99 123 78" fill="none" stroke="#718c57"/>`;
 else{const a=type==='elliptic-cylinder'?49:37,x=80-a,b=80+a,tr=type==='frustum'?.5:1;shape=`<path d="M${x} 29L${80-a*tr} 24Q80 9 ${80+a*tr} 24L${b} 79Q80 98 ${x} 79Z" ${body}/><ellipse cx="80" cy="24" rx="${a*tr}" ry="10" fill="#dce6c7" stroke="#849b6b"/>`;if(type==='tube')shape+='<ellipse cx="80" cy="24" rx="21" ry="5.5" fill="#7d9565" stroke="#71885a"/>';}
 return `<svg viewBox="0 0 160 100" aria-hidden="true"><defs><radialGradient id="${grad}" cx="25%" cy="25%" r="90%"><stop stop-color="#e3ebcf"/><stop offset=".55" stop-color="#bccc9f"/><stop offset="1" stop-color="#8fa876"/></radialGradient></defs>${shape}</svg>`;
}
