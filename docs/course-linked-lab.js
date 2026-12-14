const ink='#253a56', muted='#526984', blue='#2858a7', orange='#a9582c', green='#236c55';
const fmt=value=>Number(value.toFixed(2));
const dot=([x,y],color)=>`<circle cx="${x}" cy="${y}" r="4" fill="${color}" stroke="#fff" stroke-width="1"/>`;
const label=(x,y,text,color=ink)=>`<text x="${x}" y="${y}" fill="${color}" font-size="13">${text}</text>`;
const line=([x,y],[u,v],color=ink,width=1.6,dash='')=>`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" stroke-width="${width}"${dash?` stroke-dasharray="${dash}"`:''}/>`;
const svg=(title,body)=>`<svg viewBox="0 0 320 225" role="img" aria-label="${title}">${body}</svg>`;
const figure=(title,body)=>`<figure><figcaption>${title}</figcaption>${svg(title,body)}</figure>`;
const pointA=[10,5,6],pointB=[34,5,18],pointC=[10,22,6];
const orthographicScale=2, unfoldedScale=1.63;
const directions={
  front:{name:'主视图',map:([x,,z])=>[-x,-z]},
  top:{name:'俯视图',map:([x,y])=>[-x,y]},
  left:{name:'左视图',map:([,y,z])=>[y,-z]},
  iso:{name:'空间轴测示意',map:([x,y,z])=>[.8*(y-x),.35*(x+y)-z]},
};
const field=(name,title,min,max,value)=>`<label class="course-lab-range">${title}<output></output>
  <input name="${name}" type="range" min="${min}" max="${max}" value="${value}"></label>`;
const choices=(name,values,current)=>`<div class="course-lab-controls" role="group" aria-label="${name}">${values.map(([key,title])=>
  `<button type="button" data-linked-choice="${key}" aria-pressed="${key===current}">${title}</button>`).join('')}</div>`;

function scaleBar(scale){
  const start=22,end=start+10*scale,y=198;
  return `<g aria-hidden="true">${line([start,y],[end,y],muted,2)}
    ${line([start,y-4],[start,y+4],muted,1)}${line([end,y-4],[end,y+4],muted,1)}
    ${label(start,218,'10 mm',muted)}</g>`;
}

function projectionBoard({x,y,z}) {
  const ox=169,oy=108,s=unfoldedScale;
  const top=[ox-s*x,oy+s*y],front=[top[0],oy-s*z],left=[ox+s*y,front[1]],turn=[left[0],top[1]];
  const entries=[[front,'a′',blue,-15],[top,'a',orange,17],[left,'a″',green,-15]];
  return line([19,oy],[304,oy],muted,1)+line([ox,18],[ox,203],muted,1)
    +line([ox,oy],[266,205],muted,1,'5 4')+label(21,oy-8,'X')+label(ox+5,oy-8,'O')
    +label(ox+5,17,'Z')+label(299,oy-8,'Y')+label(270,210,'45°',muted)
    +line(front,top,orange,1,'4 4')+line(front,left,green,1,'4 4')
    +line(top,turn,blue,1,'4 4')+line(turn,left,blue,1,'4 4')
    +entries.map(([p,name,color,dy])=>dot(p,color)+label(p[0]+7,p[1]+dy,name,color)).join('')
    +scaleBar(s);
}

export function projectLinkedLessonPoint(view,point) {
  const [x,y]=directions[view].map(point);
  const scale=view==='iso'?1:orthographicScale;
  return [162+x*scale,112+y*scale];
}

function shapeBoard(view,points,edges){
  const display=raw=>projectLinkedLessonPoint(view,raw);
  const origin=display([0,0,0]);
  const axes=[[26,0,0,'X'],[0,26,0,'Y'],[0,0,24,'Z']];
  const guide=axes.map(([x,y,z,text])=>{
    const end=display([x,y,z]);
    return Math.hypot(end[0]-origin[0],end[1]-origin[1])>2?
      line(origin,end,'#9aacc2',1,'4 3')+label(end[0]+3,end[1]+11,text,muted):'';
  }).join('');
  const mapped=Object.fromEntries(Object.entries(points).map(([name,raw])=>[name,display(raw)]));
  const border=edges.map(([a,b])=>line(mapped[a],mapped[b],blue,2)).join('');
  const nodeColors=[blue,orange,green,ink];
  const markers=Object.entries(mapped).map(([name,p],index)=>dot(p,nodeColors[index])+
    label(p[0]+8,p[1]+(index%2?15:-8),name,nodeColors[index])).join('');
  return guide+border+markers+(view==='iso'?'':scaleBar(orthographicScale));
}

export function mountLinkedCourseLab(root,mode,{state,onChange}={}){
  const data={...state};
  const pointMode=mode==='linked-point',lineMode=mode==='linked-line',planeMode=mode==='linked-plane';
  const labels=[['all','三个方向'],['front','主视图'],['top','俯视图'],['left','左视图']];
  root.innerHTML=`<div class="course-linked-lab">
    <div data-linked-controls></div>
    <p class="course-linked-scale">主视、俯视和左视共用固定比例。用图中的 10 mm 标尺核对各方向的长度。</p>
    <div class="course-lab-grid" data-linked-figures></div>
    <p class="course-lab-caption" data-linked-output role="status"></p>
  </div>`;
  const controls=root.querySelector('[data-linked-controls]');
  const figures=root.querySelector('[data-linked-figures]');
  const output=root.querySelector('[data-linked-output]');
  if(pointMode){
    controls.innerHTML=field('x','X 长度',0,60,data.x)+field('y','Y 前后距离',-50,50,data.y)+field('z','Z 高度',-50,50,data.z);
  }else if(planeMode){
    controls.innerHTML=field('angle','绕 X 轴转动',0,90,data.angle);
  }else{
    const lineChoice=lineMode?choices('所观察线段',[['AB','线段 AB'],['AC','线段 AC']],data.line):
      field('depth','点 B 的前后距离 Y',0,42,data.depth);
    controls.innerHTML=lineChoice+choices('投影方向',labels,data.view);
  }
  function update(){
    for(const control of controls.querySelectorAll('input'))control.closest('label').querySelector('output').value=
      data[control.name]+(control.name==='angle'?'°':' mm');
    if(pointMode){
      const {x,y,z}=data;
      figures.innerHTML=figure('关于 OX 的三面展开',projectionBoard(data))
        +figure('空间轴测示意',shapeBoard('iso',{A:[x,y,z]},[]));
      const place=(value,positive,negative)=>value===0?'在 OX 上':`在 OX ${value>0?positive:negative} ${Math.abs(value)} mm`;
      output.textContent=`A＝(${x}, ${y}, ${z}) mm。主视 a′ ${place(z,'上方','下方')}，俯视 a ${place(y,'下方','上方')}。左视横向坐标为 ${y} mm，高度为 ${z} mm。`;
      return;
    }
    let points,edges;
    if(planeMode){
      const angle=data.angle*Math.PI/180;
      const [width,height]=[18*Math.cos(angle),18*Math.sin(angle)];
      points={A:[0,0,0],B:[33,0,0],C:[33,width,height],D:[0,width,height]};
      edges=[['A','B'],['B','C'],['C','D'],['D','A']];
      output.textContent=`转角 ${data.angle}°。空间宽 18 mm，俯视宽 ${fmt(width)} mm，主视高 ${fmt(height)} mm。`;
    }else if(lineMode){
      const letter=data.line==='AB'?'B':'C';
      const end=letter==='B'?pointB:pointC;
      points={A:pointA,[letter]:end};
      edges=[['A',letter]];
      const lengths=['front','top','left'].map(view=>fmt(Math.hypot(...directions[view].map(end)
        .map((value,index)=>value-directions[view].map(pointA)[index]))));
      output.textContent=`${data.line} 空间长度 ${fmt(Math.hypot(...end.map((value,index)=>value-pointA[index])))} mm。主视、俯视和左视长度分别为 ${lengths.join('、')} mm。`;
    }else{
      points={A:[18,12,20],B:[18,data.depth,20]};
      edges=[];
      output.textContent=data.depth===12?'A 与 B 坐标相同，三幅投影均重合。':
        `A 与 B 在主视重合。${data.depth>12?'B 在 A 前方':'A 在 B 前方'} ${Math.abs(data.depth-12)} mm，俯视和左视可以区分两点。`;
    }
    const views=planeMode||data.view==='all'?['front','top','left']: [data.view];
    figures.innerHTML=[...views,'iso'].map(view=>figure(directions[view].name,shapeBoard(view,points,edges))).join('');
  }
  controls.addEventListener('input',event=>{
    if(event.target.matches('input')){
      data[event.target.name]=event.target.valueAsNumber;
      update();
      onChange?.({...data});
    }
  });
  controls.addEventListener('click',event=>{
    const control=event.target.closest('[data-linked-choice]');
    if(!control)return;
    const key=control.dataset.linkedChoice;
    data[key==='AB'||key==='AC'?'line':'view']=key;
    for(const button of control.parentElement.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===control));
    update();
    onChange?.({...data});
  });
  update();
}
