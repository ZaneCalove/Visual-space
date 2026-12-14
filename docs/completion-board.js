import {VIEW_NAMES,KEYS,entityPoints,viewSize,maskToEntities} from './completion-core.js?v=20261130-learning-v22';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>+n.toFixed(3);
export function boardLayout(d){return {scale:Math.min(245/d.size.x,210/d.size.z,245/d.size.y),origins:{front:[355,285],left:[455,285],top:[355,375]},width:900,height:730};}
export function toBoard(d,key,p){const {scale:s,origins}=boardLayout(d),[x,y]=origins[key];return [x+(key==='left'?p[0]:-p[0])*s,y+(key==='top'?p[1]:-p[1])*s];}
export function fromBoard(d,key,p){const {scale:s,origins}=boardLayout(d),[x,y]=origins[key];return [(p[0]-x)/s*(key==='left'?1:-1),(p[1]-y)/s*(key==='top'?1:-1)];}
export function hitView(d,p){for(const k of KEYS){const q=fromBoard(d,k,p),[w,h]=viewSize(d,k);if(q[0]>=-.15&&q[1]>=-.15&&q[0]<=w+.15&&q[1]<=h+.15)return k;}return null;}
export function boardViewBox(doc, singleView) {
  if (!KEYS.includes(singleView)) return [0, 0, 900, 730];
  const a = toBoard(doc, singleView, [0, 0]);
  const b = toBoard(doc, singleView, viewSize(doc, singleView));
  const midX = (a[0] + b[0]) / 2;
  const width = Math.max(178, Math.abs(a[0] - b[0]) + 52);
  const top = singleView === 'top' ? 30 : 53;
  const bottom = singleView === 'top' ? 54 : 30;
  return [midX - width / 2, Math.min(a[1], b[1]) - top, width, Math.abs(a[1] - b[1]) + top + bottom];
}

export function boardScreenScale(doc, svg) {
  const matrix = svg?.getScreenCTM();
  return boardLayout(doc).scale * (matrix ? Math.hypot(matrix.a, matrix.b) : 1);
}

function featureMarker(doc, key, feature) {
  const [x,y] = toBoard(doc, key, feature.point);
  const label = ['端点','中点','圆心','交点'].includes(feature.label) ? feature.label : '';
  if (!label) return '';
  return `<g pointer-events="none" aria-hidden="true"><circle cx="${x}" cy="${y}" r="5.5" stroke="#2257d6" fill="#fff" stroke-width="2.2" vector-effect="non-scaling-stroke"/><path d="M${x-8} ${y}h16M${x} ${y-8}v16" fill="none" stroke="#2257d6" stroke-width=".95" vector-effect="non-scaling-stroke"/><text x="${x+10}" y="${y-11}" font-family="Microsoft YaHei,sans-serif" font-size="10" fill="#1945b3" stroke="#fff" stroke-width="2.5" paint-order="stroke">${label}</text></g>`;
}

function diagnosisOverlay(doc,key,diagnosis,index) {
  const profile=diagnosis?.views.find(view=>view.key===key);
  if (!profile) return '';
  const [width,height]=viewSize(doc,key);
  const {axisIndex,endpoints,problem}=profile;
  const point=(axisValue,other)=>axisIndex===0?[axisValue,other]:[other,axisValue];
  const span=axisIndex===0?height:width;
  const at=(value,other)=>toBoard(doc,key,point(value,other));
  const line=(a,b,color,dash='')=>`<line x1="${num(a[0])}" y1="${num(a[1])}" x2="${num(b[0])}" y2="${num(b[1])}" stroke="${color}" stroke-width="1.8" ${dash?`stroke-dasharray="${dash}"`:''} vector-effect="non-scaling-stroke"/>`;
  const band=diagnosis.bands[index];
  const concern=diagnosis.endpoints[index];
  let markers='';
  if(band) {
    const present=band.present===key;
    const ink=present?'#b44d25':'#315b98';
    const [a,b]=[at(band.from,0),at(band.to,span)];
    const x=Math.min(a[0],b[0]), y=Math.min(a[1],b[1]);
    markers+=`<rect data-complete-band="${present?'present':'missing'}" x="${num(x)}" y="${num(y)}" width="${num(Math.abs(a[0]-b[0]))}" height="${num(Math.abs(a[1]-b[1]))}" fill="${present?'#f7996b':'#78a8ed'}" fill-opacity=".26" stroke="${ink}" stroke-width="1.5" ${present?'':'stroke-dasharray="5 3"'} vector-effect="non-scaling-stroke"/>`;
  } else if(concern) {
    const [actual,expected]=key===diagnosis.views[0].key?concern.ends:[concern.ends[1],concern.ends[0]];
    markers+=line(at(actual,0),at(actual,span),'#b44d25');
    markers+=line(at(expected,0),at(expected,span),'#315b98','5 3');
  }
  if(problem||profile.exceedsFrame) {
    const [a,b]=[toBoard(doc,key,[0,0]),toBoard(doc,key,[width,height])];
    markers+=`<rect x="${num(Math.min(a[0],b[0]))}" y="${num(Math.min(a[1],b[1]))}" width="${num(Math.abs(a[0]-b[0]))}" height="${num(Math.abs(a[1]-b[1]))}" fill="none" stroke="#b44d25" stroke-width="1.6" stroke-dasharray="5 3" vector-effect="non-scaling-stroke"/>`;
    for(const point of endpoints) {
      const [cx,cy]=toBoard(doc,key,point);
      markers+=`<circle cx="${num(cx)}" cy="${num(cy)}" r="5" fill="#fff5ee" stroke="#b44d25" stroke-width="1.8" vector-effect="non-scaling-stroke"/>`;
    }
  }
  return markers?`<g data-complete-diagnosis-view="${key}" pointer-events="none" aria-hidden="true">${markers}</g>`:'';
}
function pathOf(d,key,points){return points.map((p,i)=>{const a=toBoard(d,key,p);return (i?'L':'M')+num(a[0])+','+num(a[1]);}).join(' ');}
export function drawEntitySVG(d,key,e,options={}){const selected=options.selected,overlay=options.overlay,style=e.style||'solid',color=overlay|| (selected?'#ca7a43':e.role==='hole'?'#8d76aa':style==='construction'?'#acbba1':style==='center'?'#7b92a1':'#405643'),width=selected?2.3:style==='solid'?1.75:1;const dash=style==='hidden'?'7 4':style==='center'?'13 4 2 4':style==='construction'?'3 4':'';
 if(e.type==='text'){const [x,y]=toBoard(d,key,e.points[0]);return `<text x="${x}" y="${y}" data-entity-id="${esc(e.id)}" data-entity-view="${key}" font-family="Microsoft YaHei,sans-serif" font-size="12" fill="${color}">${esc(e.text)}</text>`;}
 const closed=['rect','circle','ellipse','polygon'].includes(e.type),fill=overlay?'none':options.fill&&closed&&e.role!=='detail'?(e.role==='hole'?'#fff':'#eaf1df'):'none';return `<path d="${pathOf(d,key,entityPoints(e))}${closed?' Z':''}" data-entity-id="${esc(e.id)}" data-entity-view="${key}" fill="${fill}" fill-opacity="${e.role==='hole'?'.92':'.65'}" stroke="${color}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''} stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
}
export function maskOverlaySVG(d,key,mask,color='#8fb377',opacity=.22){if(!mask)return '';const size=viewSize(d,key),entities=maskToEntities(mask,size,'mask');return entities.map(e=>`<path d="${pathOf(d,key,e.points)} Z" fill="${e.role==='hole'?'#fff':color}" fill-opacity="${opacity}" stroke="${color}" stroke-width=".8" fill-rule="evenodd"/>`).join('');}
export function renderCompletionBoard(d,cfg={}){const {scale:s,origins}=boardLayout(d),active=cfg.active||'front';const single=KEYS.includes(cfg.singleView)?cfg.singleView:null;const label=single?'单幅编辑画板，'+VIEW_NAMES[single]:'可编辑三视图画板，主视图在左上，左视图在右上，俯视图在左下';let svg=`<svg id="completion-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${boardViewBox(d,single).join(' ')}" role="group" aria-label="${label}"><rect width="900" height="730" fill="#fdfefb"/>`;
 const line=(x1,y1,x2,y2,color,width=.8,dash='')=>`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" ${dash?`stroke-dasharray="${dash}"`:''} vector-effect="non-scaling-stroke"/>`;
 if(!single)svg+=line(55,330,835,330,'#c1ccb7',.8,'8 5')+line(405,25,405,700,'#c1ccb7',.8,'8 5')+'<g fill="#a0ad94" font-size="11"><text x="35" y="325">X</text><text x="411" y="340">O</text><text x="411" y="23">Z</text><text x="411" y="712">Yh</text><text x="830" y="346">Yw</text></g>';
 const clipdefs=[];for(const key of KEYS){const [w,h]=viewSize(d,key),[a,b]=[toBoard(d,key,[0,0]),toBoard(d,key,[w,h])],x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]);clipdefs.push(`<clipPath id="complete-clip-${key}"><rect x="${x-15}" y="${y-15}" width="${w*s+30}" height="${h*s+30}"/></clipPath>`);}svg+='<defs>'+clipdefs.join('')+'</defs>';
 for(const key of single?[single]:KEYS){const [w,h]=viewSize(d,key),[a,b]=[toBoard(d,key,[0,0]),toBoard(d,key,[w,h])],x=Math.min(a[0],b[0]),y=Math.min(a[1],b[1]),isTarget=key===d.target,view=d.views[key];
  svg+=`<rect x="${x-18}" y="${y-18}" width="${w*s+36}" height="${h*s+36}" rx="7" fill="${isTarget?'#fff9f1':'#f7faf2'}" stroke="${active===key?'#91ab76':isTarget?'#dfc4a2':'#e0e7d8'}" stroke-width="${active===key?1.6:1}" data-board-view="${key}"/>`;
  if(cfg.grid!==false){let step=cfg.snap||1;while(step*s<9)step*=2;for(let u=0;u<=w+.0001;u+=step){const a=toBoard(d,key,[u,0]),b=toBoard(d,key,[u,h]);svg+=line(...a,...b,'#e8eedf',.55);}for(let v=0;v<=h+.0001;v+=step){const a=toBoard(d,key,[0,v]),b=toBoard(d,key,[w,v]);svg+=line(...a,...b,'#e8eedf',.55);}}
  const headerY=key==='top'?y+h*s+39:y-31;svg+=`<g data-pick-view="${key}" role="button" tabindex="0" aria-label="编辑${VIEW_NAMES[key]}"><rect x="${x+w*s/2-80}" y="${headerY-16}" width="160" height="24" rx="4" fill="${active===key?'#edf3e4':'transparent'}"/><text x="${x+w*s/2}" y="${headerY}" text-anchor="middle" font-family="Microsoft YaHei,sans-serif" font-size="12" fill="${isTarget?'#bb8956':'#768d65'}">${VIEW_NAMES[key]} · ${isTarget?'待补全':cfg.locked?'已知 / 已锁定':'已知 / 可编辑'}</text></g>`;
  svg+=`<g clip-path="url(#complete-clip-${key})">`;
  if(view.image){const im=view.image,p=toBoard(d,key,[im.u,im.v]),q=toBoard(d,key,[im.u+im.w,im.v+im.h]);svg+=`<image href="${esc(im.data)}" x="${Math.min(p[0],q[0])}" y="${Math.min(p[1],q[1])}" width="${im.w*s}" height="${im.h*s}" opacity="${im.opacity}" preserveAspectRatio="none"/>`;if(im.useMask&&im.mask){const mask=im.mask;let path='';for(let iy=0;iy<mask.h;iy++){let start=-1;for(let ix=0;ix<=mask.w;ix++){const yes=ix<mask.w&&mask.bits[iy*mask.w+ix];if(yes&&start<0)start=ix;if(!yes&&start>=0){const left=(key==='left'?start:mask.w-ix)/mask.w*im.w+im.u,right=(key==='left'?ix:mask.w-start)/mask.w*im.w+im.u,bottom=(key==='top'?iy:mask.h-iy-1)/mask.h*im.h+im.v,top=bottom+im.h/mask.h;path+=pathOf(d,key,[[left,bottom],[right,bottom],[right,top],[left,top]])+'Z';start=-1;}}}svg+=`<path d="${path}" fill="#9cbb81" opacity=".3"/>`;}}
  for(const e of view.entities)svg+=drawEntitySVG(d,key,e,{fill:cfg.fill,selected:cfg.selected===e.id&&active===key});
  if(isTarget&&cfg.candidateMask)svg+=maskOverlaySVG(d,key,cfg.candidateMask,'#759f68',.2);
  if(isTarget&&cfg.answer)for(const e of cfg.answer)svg+=drawEntitySVG(d,key,e,{overlay:'#bc9e6a'});
  if(isTarget&&cfg.missing)for(const e of cfg.missing)svg+=drawEntitySVG(d,key,{id:'missing',type:'line',points:[e.a,e.b],style:e.style,role:'detail'},{overlay:'#cf8172'});
  if(cfg.preview&&active===key)svg+=drawEntitySVG(d,key,{...cfg.preview,id:'preview'},{overlay:'#c97c43'});
  svg+=diagnosisOverlay(d,key,cfg.diagnosis,cfg.diagnosisIndex);
  if(cfg.selected&&active===key){const e=view.entities.find(e=>e.id===cfg.selected);if(e)for(const [i,p]of e.points.entries()){const [cx,cy]=toBoard(d,key,p);svg+=`<circle cx="${cx}" cy="${cy}" r="6" fill="#fff" stroke="#c7804b" stroke-width="1.5" data-handle-id="${esc(e.id)}" data-handle-point="${i}"/><circle cx="${cx}" cy="${cy}" r="11" fill="transparent" data-handle-id="${esc(e.id)}" data-handle-point="${i}"/>`;}}
  svg+='</g>';
  if(!view.entities.length&&!view.image&&!(isTarget&&(cfg.candidateMask||cfg.answer))){svg+=`<text x="${x+w*s/2}" y="${y+h*s/2}" text-anchor="middle" font-size="12" fill="#b0bda1">${isTarget?'在这里补全，或生成候选外轮廓':'点击此视图，自由绘图或上传题图'}</text>`;}
  svg+=`<text x="${x+2}" y="${y+h*s+13}" font-size="9" fill="#a9b69a">${key==='front'?'X 长 × Z 高':key==='top'?'X 长 × Y 宽':'Y 宽 × Z 高'} · ${w} × ${h}</text>`;
 }
 if(!single && cfg.guides!==false){for(const u of [0,d.size.x]){const a=toBoard(d,'front',[u,d.size.z]),b=toBoard(d,'top',[u,d.size.y]);svg+=line(a[0],a[1]-10,b[0],b[1]+10,'#c8aa86',.7,'4 5');}for(const z of [0,d.size.z]){const a=toBoard(d,'front',[d.size.x,z]),b=toBoard(d,'left',[d.size.y,z]);svg+=line(a[0]-10,a[1],b[0]+10,b[1],'#a0b691',.7,'4 5');}for(const y of [0,d.size.y]){const a=toBoard(d,'top',[0,y]),b=toBoard(d,'left',[y,0]);svg+=`<path d="M${a[0]+5} ${a[1]}H${b[0]}V${b[1]+5}" fill="none" stroke="#a7becb" stroke-width=".7" stroke-dasharray="4 5"/>`;}svg+=line(455,375,455+d.size.y*s+15,375+d.size.y*s+15,'#b9cbd1',.7,'4 5');}
 if(!single && cfg.hover&&cfg.guides!==false){const axes={};const [a,b]=({front:['x','z'],top:['x','y'],left:['y','z']})[active];axes[a]=cfg.hover[0];axes[b]=cfg.hover[1];if(axes.x!==undefined){const p=toBoard(d,'front',[axes.x,0]),q=toBoard(d,'top',[axes.x,d.size.y]);svg+=line(p[0],50,q[0],q[1]+10,'#d29a69',1,'4 3');}if(axes.z!==undefined){const p=toBoard(d,'front',[d.size.x,axes.z]),q=toBoard(d,'left',[d.size.y,axes.z]);svg+=line(p[0]-10,p[1],q[0]+10,q[1],'#85a96e',1,'4 3');}if(axes.y!==undefined){const p=toBoard(d,'top',[0,axes.y]),q=toBoard(d,'left',[axes.y,0]);svg+=`<path d="M${p[0]+5} ${p[1]}H${q[0]}V55" fill="none" stroke="#779fb8" stroke-width="1" stroke-dasharray="4 3"/>`;}}
 if(!single)svg+='<g font-family="Microsoft YaHei,sans-serif" fill="#9cab8e" font-size="10"><text x="525" y="635">主 ↔ 俯：长对正</text><text x="525" y="657">主 ↔ 左：高平齐</text><text x="525" y="679">俯 ↔ 左：宽相等</text><text x="525" y="707">第一角投影 · 同一比例</text></g>';
 if(cfg.feature)svg+=featureMarker(d,single||active,cfg.feature);return svg+'</svg>';
}
