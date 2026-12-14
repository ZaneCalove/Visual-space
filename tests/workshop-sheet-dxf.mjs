import assert from 'node:assert/strict';
import {drawingDxfFromTrees} from '../docs/workshop-sheet-dxf.js';

const node=(tag,attributes={},children=[],text='')=>({tag,attributes,children,text});
const lines=(x1,y1,x2,y2)=>node('line',{x1,y1,x2,y2,stroke:'#123'});
const hatch=node('defs',{},[node('pattern',{id:'h',width:6,height:6,patternTransform:'rotate(45)'})]);
const axis=node('g',{'data-sheet-bore-centerlines':'true'},[lines(30,22,35,22)]);
const caption=node('g',{'data-sheet-title-block':'true'},[node('text',{x:9,y:9,'text-anchor':'middle'},[],'图号 VW-01')]);
const dim=node('g',{'data-sheet-print-mark':'0'},[lines(35,40,65,40),node('text',{x:50,y:38},[],'30')]);
const page=node('svg',{viewBox:'0 0 297 210'},[
  hatch, axis, caption, dim,
  node('rect',{'data-sheet-print-frame':'true',x:7,y:7,width:283,height:196,stroke:'#321'}),
  node('g',{'data-wk-view':'top'},[node('circle',{cx:45,cy:40,r:7,stroke:'#111'}),
    node('path',{d:'M 52 40 A 7 7 0 0 1 45 47',stroke:'#111'})]),
  node('path',{d:'M 15 15 H 40 V 40 H 15 Z M 18 18 H 22 V 22 H 18 Z',stroke:'#111',fill:'url(#h)','fill-rule':'evenodd'}),
]);
const worksheet={cadUnit:10,paperScale:5,cadDimensions:{0:{kind:'distance',points:[[35,42],[65,42]]}}};
const dxf=drawingDxfFromTrees([page,page],[{worksheet},{worksheet}],297,210);
const tags=dxf.trimEnd().split('\r\n');
const has=(code,value)=>tags.some((tag,i)=>i%2===0&&tag===String(code)&&tags[i+1]===String(value));
for(const type of ['TEXT', 'DIMENSION', 'CIRCLE', 'ARC', 'HATCH', 'LWPOLYLINE'])assert.ok(has(0,type),type);
for(const layer of ['AXES','FRAME','MARKS','TITLE','TOP_VISIBLE','SECTION_HATCH'])assert.ok(has(8,layer),layer);
assert.match(dxf,/\$INSUNITS\r\n70\r\n4\r\n/);
assert.match(dxf,/144\r\n2\r\n/);
assert.match(dxf,/2\r\n\*D2\r\n/);
assert.match(dxf,/91\r\n2\r\n92\r\n3\r\n/);
assert.match(dxf,/10\r\n322\r\n20\r\n203\r\n/);
assert.ok(has(1,'图号 VW-01'));
assert.doesNotMatch(dxf,/NaN|Infinity|undefined/);
console.log('PASS: engineering DXF uses millimeter paper, layer names, native dimensions and curves, hatch islands, Unicode, and separated pages.');
