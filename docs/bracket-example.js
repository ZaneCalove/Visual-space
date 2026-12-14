import * as THREE from './vendor/three.module.js';
import {cutFeature,machiningRecipe,machiningStep} from './workshop-modeling-core.js?v=20261202-v29';
import {packWorkshopModel} from './workshop-projects.js?v=20261202-v29';
import {bindWorkshopHole} from './workshop-geometry.js?v=20261202-v29';

export const bracketName='带斜面与双孔的支架';
const unit=10;

function bracketStock() {
  const outline=new THREE.Shape();
  const profile=[[0,0],[8,0],[8,3.4],[6.6,3.4],[4.7,1.8],[0,1.8]];
  profile.forEach(([x,z],i)=>i?outline.lineTo(x,z):outline.moveTo(x,z));
  outline.closePath();
  const geometry=new THREE.ExtrudeGeometry(outline,{depth:5,bevelEnabled:false});
  geometry.rotateX(Math.PI/2).translate(0,5,0);
  geometry.computeBoundingBox();
  return {id:'bracket-stock',name:'支架毛坯',level:'综合案例',geometry,mmPerUnit:unit};
}

export function createBracketExample() {
  const stock=bracketStock();
  const steps=[];
  const [through,blind]=[
    {type:'through',featureId:'bracket-through',point:[1.45,2.5,1.8],normal:[0,0,1],diameter:.8},
    {type:'blind',featureId:'bracket-blind',point:[3.45,2.5,1.8],normal:[0,0,1],diameter:1,depth:1.1},
  ];
  let current=stock;
  try {
    for(const recipe of [through,blind]) {
      const requested=machiningStep(stock,recipe);
      const next=cutFeature(current,machiningRecipe(current,requested));
      steps.push({...requested,removedVolume:next.workshopRemovedVolume});
      if(current!==stock)current.geometry.dispose();
      current=next;
    }
    const model={...current,id:'teaching-bracket',name:bracketName,level:'综合案例',mmPerUnit:unit,
      workshopMachining:{version:1,base:packWorkshopModel(stock),steps,legacy:[]}};
    const section={id:'bracket-section',label:'A–A',spec:{direction:'front',depth:.5,mode:'full'}};
    const holeNote=(x,diameter,rotation)=>bindWorkshopHole(model,{kind:'hole',view:'top',
      points:[[-x-diameter/2,2.5]],center:[-x,2.5],value:diameter,rotation});
    const marks=[holeNote(1.45,.8,-Math.PI/4),holeNote(3.45,1,Math.PI*.7)].filter(Boolean);
    return {name:bracketName,model,unit,tool:'sheet',sections:[section],states:{
      sheet:{panel:'paper',paperKind:'A4',requestedScale:'1',showSection:true,title:bracketName,
        marks,view:'top',mode:'diameter'},
      views:{mode:'section',controls:{section:{direction:'front',depth:'50','section-mode':'full','saved-section':section.id}}},
    }};
  } catch(error) {
    if(current!==stock)current.geometry.dispose();
    throw error;
  } finally {
    stock.geometry.dispose();
  }
}
