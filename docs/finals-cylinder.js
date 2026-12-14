const turn=Math.PI*2;
const TAU_STEPS=128;
const xCut=.28;
const presets={
  oblique:{label:'斜切',rise:.74,center:1.5,shape:'完整椭圆',detail:'切面沿左右方向升高，两端都落在圆柱的顶面与底面之间。主视沿切面看过去得到斜线，俯视中的圆周给母线位置，左视把前后位置和高度拼成椭圆。'},
  horizontal:{label:'垂直轴线切',rise:0,center:1.5,shape:'圆',detail:'切面水平，圆周上每一点都切在同一高度。俯视正对切面，看见实形。主视和左视都把这个圆压成一条水平线。'},
  vertical:{label:'平行轴线切',shape:'矩形',detail:'切面沿轴线方向，和圆柱侧面相交于两条母线。切面与顶面、底面相交又各给一条直边，四边围成矩形。只看圆柱侧面时，对应的是两条平行线。'},
  clipped:{label:'斜切碰到顶面',rise:.74,center:2.63,shape:'椭圆弧加端面直边',detail:'把斜切面向上移。超出顶面的一段椭圆没有材料可切。平面在顶面留下蓝色弦，两端正好接上侧面剩下的橙色椭圆弧。'},
};
const stages=[
  {label:'认切面',title:'橙色边界来自圆柱侧面，蓝色直边来自端面',body:'先比较切面与圆柱轴线，再看切面是否遇到顶面或底面。最后换到正对切面的方向确认实形。'},
  {label:'找特殊点',title:'先把最高、最低和转向位置固定下来',body:'斜切方向的两个端点控制高低。俯视圆的最前与最后位置决定左视椭圆的两个转向点。它们先定住了曲线的范围。'},
  {label:'传一般点',title:'沿着同一条母线，把深浅和高度交给左视',body:'主视中黄色竖线是该点所在的母线投影。它与橙色斜线的交点定高度。俯视中沿圆周找到同一点，把它离宽度中心线的距离与前后方向带到左视。'},
  {label:'连线与判虚实',title:'沿着圆周顺序连，并从实际观察方向核对',body:'先用俯视确认前后顺序，再看左视哪些截边露出。此例从左看，远侧截边高过近侧，能露出来。平行轴线切的示例里，柱壁挡住切面，两条内部边用虚线。'},
];
const points=[
  {label:'最低点 A',angle:180},
  {label:'左视转向点 B',angle:90},
  {label:'一般点 P',angle:48},
  {label:'最高点 C',angle:0},
  {label:'左视转向点 D',angle:270},
];
const figureNames=['立体 · 保留下方或左侧','主视图 · 长与高','俯视图 · 长与宽','左视图 · 宽与高','正对切面 · 截面实形'];
const colors={ink:'#243751',mute:'#8c9bb0',grid:'#d9e5f3',side:'#b75114',end:'#185ca8',highlight:'#8e5108',guide:'#926621',panel:'#f8fbff',sharp:'#895408'};

const ringPoint=(angle,height)=>[Math.cos(angle),Math.sin(angle),height];
const arc=(start,end,at)=>Array.from({length:TAU_STEPS+1},(_,index)=>at(start+(end-start)*index/TAU_STEPS));
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
const level=(cut,x)=>cut.center+cut.rise*x;
const dashed=[4,4];

export function finalsCylinderSection(mode,incline=37){
  if(mode==='vertical'){
    const y=Math.sqrt(1-xCut*xCut);
    const corners=[[xCut,-y,0],[xCut,y,0],[xCut,y,3],[xCut,-y,3]];
    const wall=[[corners[1],corners[2]],[corners[3],corners[0]]];
    const ends=[[corners[0],corners[1]],[corners[2],corners[3]]];
    return {mode,wall,ends,boundary:corners,start:Math.acos(xCut),vertical:true};
  }
  const preset=presets[mode]??presets.oblique;
  const cut={center:preset.center,rise:mode==='oblique'?Math.tan(clamp(incline,12,54)*Math.PI/180):preset.rise};
  const topX=cut.rise===0?1:Math.min(1,(3-cut.center)/cut.rise);
  const start=Math.acos(topX);
  const rim=arc(start,turn-start,angle=>ringPoint(angle,level(cut,Math.cos(angle))));
  const ends=start>0?[[rim.at(-1),rim[0]]]:[];
  return {mode,...cut,wall:[rim],ends,boundary:rim,start,vertical:false};
}

function path(ctx,vertices,{stroke=colors.ink,fill,width=1.35,dash=[],closed=false}={}){
  if(!vertices.length)return;
  ctx.beginPath();
  ctx.moveTo(...vertices[0]);
  for(const point of vertices.slice(1))ctx.lineTo(...point);
  if(closed)ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill();}
  if(stroke){ctx.setLineDash(dash);ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();ctx.setLineDash([]);}
}

function dot(ctx,[x,y],label=''){
  ctx.beginPath();
  ctx.arc(x,y,5.4,0,turn);
  ctx.fillStyle='#fff7d1';ctx.fill();
  ctx.strokeStyle=colors.highlight;ctx.lineWidth=2;ctx.stroke();
  if(label){
    ctx.font='700 14px system-ui,sans-serif';ctx.textAlign=x>199?'right':'left';
    ctx.lineWidth=4;ctx.strokeStyle='white';
    ctx.strokeText(label,x+(x>199?-8:8),y-8);
    ctx.fillStyle=colors.sharp;ctx.fillText(label,x+(x>199?-8:8),y-8);
  }
}

function prepare(canvas){
  const ctx=canvas.getContext('2d');
  if(!ctx)return null;
  ctx.setTransform(2,0,0,2,0,0);
  ctx.clearRect(0,0,canvas.width/2,canvas.height/2);
  ctx.lineJoin='round';ctx.lineCap='round';
  return ctx;
}

function drawSpace(canvas,section,position,view){
  const ctx=prepare(canvas);
  if(!ctx)return;
  const yaw=view*turn/8-.55;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const project=([x,y,z])=>[190+77*(x*c-y*s),139+77*(.35*(x*s+y*c)-.86*(z-1.5))];
  const line=(world,opts)=>path(ctx,world.map(project),opts);
  const bottom=arc(0,turn,angle=>ringPoint(angle,0));
  const top=arc(0,turn,angle=>ringPoint(angle,3));
  line(bottom,{stroke:colors.mute,dash:dashed});
  line(top,{stroke:colors.mute,dash:dashed});
  for(const angle of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
    line([ringPoint(angle,0),ringPoint(angle,3)],{stroke:colors.mute,dash:dashed});
  }
  const columns=arc(0,turn,angle=>{
    const x=Math.cos(angle);
    const height=section.vertical?3:Math.min(3,level(section,x));
    return [ringPoint(angle,0),ringPoint(angle,height),angle];
  });
  const front=columns.slice(1).map((column,index)=>[columns[index],column]).filter(([a,b])=>{
    const x=Math.cos((a[2]+b[2])/2),y=Math.sin((a[2]+b[2])/2);
    return x*s+y*c>=0&&(!section.vertical||x<=xCut);
  });
  for(const [[a,b],[c,d]] of front)line([a,c,d,b],{stroke:null,fill:'#c7ddf1',closed:true});
  for(const [[a],[b]] of front)line([a,b],{stroke:colors.ink});
  if(section.ends.length&&!section.vertical){
    const cap=arc(-section.start,section.start,angle=>ringPoint(angle,3));
    line(cap,{stroke:colors.mute,fill:'#e9f2fb',closed:true});
  }
  if(section.vertical)line(arc(section.start,turn-section.start,angle=>ringPoint(angle,3)),{stroke:colors.mute,fill:'#e9f2fb',closed:true});
  const cutFacesViewer=section.vertical?s>0:.35/.86-section.rise*s>0;
  if(cutFacesViewer)line(section.boundary,{stroke:null,fill:'#f8d2a1',closed:true});
  section.wall.forEach(curve=>{
    if(cutFacesViewer){line(curve,{stroke:colors.side,width:2.2});return;}
    line(curve,{stroke:colors.side,dash:dashed,width:1.45});
    if(!section.vertical){
      for(let i=1;i<curve.length;i++){
        if(curve[i][0]*s+curve[i][1]*c>=0)line([curve[i-1],curve[i]],{stroke:colors.side,width:2.2});
      }
    }
  });
  section.ends.forEach((curve,index)=>line(curve,{stroke:colors.end,width:2.45,dash:section.vertical&&!cutFacesViewer&&index===0?dashed:[]}));
  if(position){
    line([[position[0],position[1],0],position],{stroke:colors.guide,width:1.7,dash:dashed});
    dot(ctx,project(position),position.label);
  }
}

const projectors=[
  ([x,,z])=>[120+48*x,170-48*z],
  ([x,y])=>[120+48*x,90+48*y],
  ([,y,z])=>[120+48*y,170-48*z],
];

function drawView(canvas,index,section,position,showGuides){
  const ctx=prepare(canvas);
  if(!ctx)return;
  const project=projectors[index];
  const line=(world,opts)=>path(ctx,world.map(project),opts);
  if(index===1){
    const original=arc(0,turn,angle=>ringPoint(angle,0));
    line(original,{stroke:colors.mute,dash:dashed});
    if(section.vertical){
      const kept=arc(section.start,turn-section.start,angle=>ringPoint(angle,0));
      line(kept,{stroke:colors.ink,fill:'#e9f2fb',closed:true});
    }else line(original,{stroke:colors.ink,fill:'#eef4fa',closed:true});
    const centerLine={stroke:colors.mute,dash:[8,3,1,3],width:.85};
    line([[-1.25,0,0],[1.25,0,0]],centerLine);
    line([[0,-1.25,0],[0,1.25,0]],centerLine);
  }else{
    const ground=index===0?x=>[x,0,0]:y=>[0,y,0];
    const raised=(u,z)=>index===0?[u,0,z]:[0,u,z];
    line([ground(-1),ground(1),raised(1,3),raised(-1,3)],{stroke:colors.mute,dash:dashed,closed:true});
    const right=index===0&&section.vertical?xCut:1;
    const topProfile=arc(-1,right,u=>{
      const z=section.vertical?3:Math.min(3,index===0?level(section,u):level(section,Math.sqrt(Math.max(0,1-u*u))));
      return raised(u,z);
    });
    line([ground(right),ground(-1),...topProfile],{stroke:colors.ink,fill:'#eef4fa',closed:true});
    line([raised(0,-.09),raised(0,3.14)],{stroke:colors.mute,dash:[8,3,1,3],width:.9});
    if(showGuides&&position){
      line([ground(index===0?position[0]:position[1]),raised(index===0?position[0]:position[1],3)],{stroke:colors.guide,dash:dashed,width:1.3});
      if(index===2)line([raised(-1.23,position[2]),raised(1.23,position[2])],{stroke:colors.guide,dash:dashed,width:1.3});
    }
  }
  const endLines=index===2&&section.vertical?[]:section.ends;
  for(const [curves,color] of [[section.wall,colors.side],[endLines,colors.end]]){
    curves.forEach(curve=>line(curve,{stroke:color,width:2.15,dash:index===2&&section.vertical?dashed:[]}));
  }
  if(position){
    const [x,y]=project(position);
    if(index===1&&showGuides){
      path(ctx,[[x,21],[x,y],[194,y]],{stroke:colors.guide,dash:dashed});
    }
    dot(ctx,[x,y],position.label);
  }
}

function drawTrueShape(canvas,section,position){
  const ctx=prepare(canvas);
  if(!ctx)return;
  const stretch=section.vertical?1:Math.hypot(1,section.rise);
  const scale=section.vertical?43:53/Math.max(1,stretch*.79);
  const project=([x,y,z])=>section.vertical?[120+scale*y,90-scale*(z-1.5)]:[120+scale*y,90-scale*x*stretch];
  path(ctx,section.boundary.map(project),{stroke:null,fill:'#f9e4c8',closed:true});
  section.wall.forEach(curve=>path(ctx,curve.map(project),{stroke:colors.side,width:2.3}));
  section.ends.forEach(curve=>path(ctx,curve.map(project),{stroke:colors.end,width:2.6}));
  if(position)dot(ctx,project(position),position.label);
}

export function mountFinalsCylinder(host,{signal}={}){
  if(!host||signal?.aborted)return;
  host.innerHTML=`<h3>图 27 逐点演示 · 一条截线在四个方向长什么样</h3>
    <p>把圆柱想成一捆竖直的细棒。一张平面穿过它，每根细棒只提供一个交点。转动圆柱、移动切面或选一个点，下面的图会一起更新。</p>
    <div class="finals-picture-tabs" role="group" aria-label="选择圆柱切面">
      ${Object.entries(presets).map(([key,mode])=>`<button type="button" data-cylinder-mode="${key}" aria-pressed="${key==='oblique'}">${mode.label}</button>`).join('')}
    </div>
    <div class="finals-cylinder-space">
      <figure><canvas width="760" height="548" role="img" aria-label="${figureNames[0]}"></canvas><figcaption>${figureNames[0]}</figcaption></figure>
      <div class="finals-cylinder-controls">
        <p class="finals-cylinder-shape"><strong>正对切面看到</strong> <span data-cylinder-shape>完整椭圆</span></p>
        <p data-cylinder-detail></p>
        <label for="finals-cylinder-angle" data-cylinder-angle-row>改变切面倾斜程度 <input id="finals-cylinder-angle" type="range" min="12" max="54" value="37"></label>
        <button class="finals-cylinder-rotate" type="button" data-cylinder-rotate>转动观察方向</button>
      </div>
    </div>
    <div class="finals-picture-tabs" role="group" aria-label="从识别切面到连线">
      ${stages.map((stage,index)=>`<button type="button" data-cylinder-stage="${index}" aria-pressed="${index===0}">${stage.label}</button>`).join('')}
    </div>
    <div class="finals-cylinder-step"><h4 data-cylinder-step-title></h4><p data-cylinder-step-body></p></div>
    <label data-cylinder-point-row hidden for="finals-cylinder-point">追踪指定的点
      <select id="finals-cylinder-point">${points.map((point,index)=>`<option value="${index}">${point.label}</option>`).join('')}</select>
    </label>
    <p data-cylinder-status role="status" class="finals-cylinder-status"></p>
    <div class="finals-cylinder-views">${figureNames.slice(1).map(name=>`<figure><canvas width="480" height="360" role="img" aria-label="${name}"></canvas><figcaption>${name}</figcaption></figure>`).join('')}</div>
    <ul class="finals-cylinder-key" aria-label="示意图图例"><li><i></i>圆柱侧面留下的截边</li><li><i></i>端面留下的直边</li><li><i></i>原圆柱的辅助轮廓</li><li><i></i>正在追踪的点和投影线</li></ul>
    <p class="finals-meta">依图 27 的作图方法重绘。长版第 61–63 页、短版第 58–60 页讲圆柱截切与取点。长版第 85–87 页、短版第 74–76 页另有多切面错图对照。</p>`;
  const get=selector=>host.querySelector(selector);
  const canvases=[...host.querySelectorAll('canvas')];
  const modes=[...host.querySelectorAll('[data-cylinder-mode]')];
  const stageButtons=[...host.querySelectorAll('[data-cylinder-stage]')];
  const angle=get('#finals-cylinder-angle');
  const select=get('#finals-cylinder-point');
  const options={signal};
  let mode='oblique',stage=0,view=0;

  function draw(){
    const section=finalsCylinderSection(mode,Number(angle.value));
    const oblique=mode==='oblique';
    const point=points[Number(select.value)];
    const mark=oblique&&stage>0&&stage<3;
    const rad=point.angle*Math.PI/180;
    const position=mark?Object.assign(ringPoint(rad,level(section,Math.cos(rad))),{label:point.label.at(-1)}):null;
    get('[data-cylinder-shape]').textContent=presets[mode].shape;
    get('[data-cylinder-detail]').textContent=presets[mode].detail;
    get('[data-cylinder-angle-row]').hidden=!oblique;
    get('[data-cylinder-point-row]').hidden=!mark;
    get('[data-cylinder-step-title]').textContent=stages[stage].title;
    get('[data-cylinder-step-body]').textContent=stages[stage].body;
    const angleText=Number(angle.value)<25?'较缓':Number(angle.value)>44?'较陡':'中等';
    angle.setAttribute('aria-valuetext',angleText);
    get('[data-cylinder-status]').textContent=position?`正在追踪${point.label}。先沿主视的黄色投影线收集高度，再从俯视带来前后位置，两条辅助线在左视的同名点相交。`:`当前截面为${presets[mode].shape}。`;
    modes.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.cylinderMode===mode)));
    stageButtons.forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.cylinderStage)===stage)));
    drawSpace(canvases[0],section,position,view);
    for(let i=0;i<3;i++)drawView(canvases[i+1],i,section,position,stage===2);
    drawTrueShape(canvases[4],section,position);
  }
  modes.forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.cylinderMode;stage=0;draw();},options));
  stageButtons.forEach(button=>button.addEventListener('click',()=>{
    stage=Number(button.dataset.cylinderStage);
    if(stage===1||stage===2){mode='oblique';select.value=stage===1?'0':'2';}
    draw();
  },options));
  angle.addEventListener('input',draw,options);
  select.addEventListener('change',draw,options);
  get('[data-cylinder-rotate]').addEventListener('click',()=>{view=(view+1)%8;draw();},options);
  draw();
}
