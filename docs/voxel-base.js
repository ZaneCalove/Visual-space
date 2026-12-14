const copy=x=>JSON.parse(JSON.stringify(x));
export function validateVoxelBase(input){
 if(!input||!Array.isArray(input.grid)||input.grid.length!==3||!input.grid.every(n=>Number.isInteger(n)&&n>=1&&n<=32)||!Array.isArray(input.bits)||input.bits.length!==input.grid.reduce((a,b)=>a*b,1)||!input.bits.every(n=>n===0||n===1))throw new Error('候选立体网格无效，单轴最多 32 格。');
 return {grid:[...input.grid],bits:[...input.bits]};
}
// Merge coplanar voxel faces before Boolean operations. No internal voxel seams.
export function voxelFaces(base,size){
 const n=base.grid,has=p=>p.every((v,i)=>v>=0&&v<n[i])&&base.bits[(p[2]*n[1]+p[1])*n[0]+p[0]],faces=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const u=(axis+1)%3,v=(axis+2)%3;
  for(let plane=0;plane<=n[axis];plane++){
   const mask=new Uint8Array(n[u]*n[v]);
   for(let j=0;j<n[v];j++)for(let i=0;i<n[u];i++){const p=[0,0,0];p[axis]=sign===1?plane-1:plane;p[u]=i;p[v]=j;const q=[...p];q[axis]+=sign;if(has(p)&&!has(q))mask[j*n[u]+i]=1;}
   for(let j=0;j<n[v];j++)for(let i=0;i<n[u];i++)if(mask[j*n[u]+i]){
    let width=1,height=1;while(i+width<n[u]&&mask[j*n[u]+i+width])width++;
    outer:while(j+height<n[v]){for(let x=0;x<width;x++)if(!mask[(j+height)*n[u]+i+x])break outer;height++;}
    const corners=[[i,j],[i+width,j],[i+width,j+height],[i,j+height]];if(sign<0)corners.reverse();
    faces.push(corners.map(([a,b])=>{const p=[0,0,0];p[axis]=plane;p[u]=a;p[v]=b;return p.map((x,k)=>x/n[k]*size[k]);}));
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)mask[(j+y)*n[u]+i+x]=0;
   }
  }
 }return faces;
}
function cleanState(s){
 if(s?.version!==1||!Array.isArray(s.size)||s.size.length!==3||!s.size.every(n=>Number.isFinite(n)&&n>=.5&&n<=30)||!Array.isArray(s.cells)||s.cells.length||!Array.isArray(s.operations)||s.operations.length>24)throw new Error('可编辑立体工程格式无效。');
 const baseVoxels=validateVoxelBase(s.baseVoxels),operations=s.operations.map(op=>{
  const a=op.plane==='xy'?2:op.plane==='xz'?1:0,uv=op.plane==='xy'?[0,1]:op.plane==='xz'?[0,2]:[1,2];
  if(!['xy','xz','yz'].includes(op.plane)||!['add','cut'].includes(op.action)||!Number.isFinite(op.from)||!Number.isFinite(op.to)||op.from<0||op.to>s.size[a]||op.to-op.from<.05||!Array.isArray(op.points)||op.points.length<3||op.points.length>16||!op.points.every(p=>Array.isArray(p)&&p.length===2&&p.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=s.size[uv[i]])))throw new Error('立体割补步骤无效。');
  return {action:op.action,plane:op.plane,from:op.from,to:op.to,points:copy(op.points)};
 });
 return {version:1,name:String(s.name||'两视图推导立体').slice(0,40),size:[...s.size],cells:[],operations,baseVoxels};
}
export function validateEditableSolid(input){
 if(!input)return null;
 return {state:cleanState(input.state),original:cleanState(input.original),sourceHash:String(input.sourceHash||'').slice(0,64),candidateName:String(input.candidateName||'候选立体').slice(0,80)};
}
