import {normalizeShaftState} from './course-context.js';

export const defaultShaftState=Object.freeze({chamfer:2,fillet:2,groove:3,boreChamfer:2,mode:'views'});
export const shaftDimensions=Object.freeze({length:50,shoulder:22,shaftDiameter:20,flangeDiameter:30,boreDiameter:20.2,bushingDiameter:32,bushingLength:20,grooveDepth:1.2});

export function shaftProfiles(input){
  const state=normalizeShaftState(input)??defaultShaftState;
  const {chamfer,fillet,groove,boreChamfer}=state;
  const {length,shoulder,shaftDiameter,flangeDiameter,boreDiameter,bushingDiameter,bushingLength,grooveDepth}=shaftDimensions;
  const r=shaftDiameter/2, flange=flangeDiameter/2, bore=boreDiameter/2, cover=bushingDiameter/2;
  const grooveStart=shoulder+fillet+1;
  const shaft=[[0,0],[flange,0],[flange,shoulder],[r+fillet,shoulder]];
  if(fillet){
    const tangent=fillet*(1-Math.SQRT1_2);
    shaft.push({end:[r,shoulder+fillet],via:[r+tangent,shoulder+tangent]});
  }
  if(groove)shaft.push([r,grooveStart],[r-grooveDepth,grooveStart],
    [r-grooveDepth,grooveStart+groove],[r,grooveStart+groove]);
  if(chamfer)shaft.push([r,length-chamfer]);
  shaft.push([r-chamfer,length],[0,length]);
  const bushing=[[bore+boreChamfer,0],[cover,0],[cover,bushingLength],[bore,bushingLength]];
  if(boreChamfer)bushing.push([bore,boreChamfer]);
  const residual=Number((bore+boreChamfer-r-fillet).toFixed(2));
  return {state,shaft,bushing,grooveStart,residual,canSeat:residual>=0,tipDiameter:2*(r-chamfer)};
}

export function radialSketch(profile,scale=1){
  const asPoint=point=>point.map(value=>value*scale);
  return {start:asPoint(profile[0]),segments:profile.slice(1).map(point=>Array.isArray(point)?{end:asPoint(point)}:
    {end:asPoint(point.end),via:asPoint(point.via)})};
}
