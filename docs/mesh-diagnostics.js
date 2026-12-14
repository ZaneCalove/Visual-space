export const meshIssueLabels={boundary:'自由边',nonmanifold:'多面共边',inconsistent:'面朝向不一致',degenerate:'退化三角面'};
const kinds=Object.keys(meshIssueLabels);
const locationLimit=60;

function modelPoint(point){
  return Array.isArray(point)&&point.length===3&&point.every(value=>Number.isFinite(value)&&Math.abs(value)<=1e6);
}

export function normalizeMeshDiagnostics(report){
  if(report?.version!==1||!report.counts||!Number.isInteger(report.triangleCount)||report.triangleCount<1||report.triangleCount>12000)return null;
  const counts={},locations={};
  for(const kind of kinds){
    const count=report.counts[kind], pointsPerIssue=kind==='degenerate'?1:2;
    if(!Number.isSafeInteger(count)||count<0||count>3*report.triangleCount)return null;
    counts[kind]=count;
    const source=report.locations?.[kind];
    locations[kind]=Array.isArray(source)?source.slice(0,Math.min(count,locationLimit)).filter(item=>
      Array.isArray(item)&&item.length===pointsPerIssue&&item.every(modelPoint)).map(item=>item.map(point=>[...point])):[];
  }
  return {version:1,triangleCount:report.triangleCount,stage:report.stage==='source'?'source':'current',counts,locations};
}

export function mapMeshDiagnostics(report,transform,stage=report?.stage){
  const diagnostics=normalizeMeshDiagnostics(report);
  if(!diagnostics)return undefined;
  diagnostics.stage=stage==='source'?'source':'current';
  for(const kind of kinds)diagnostics.locations[kind]=diagnostics.locations[kind].map(item=>item.map(transform));
  return diagnostics;
}

export function meshDiagnosticFindings(report){
  return kinds.filter(kind=>report?.counts?.[kind]>0).map(kind=>({kind,label:meshIssueLabels[kind],count:report.counts[kind]}));
}

export const meshDiagnosticSummary=report=>meshDiagnosticFindings(report).map(({label,count})=>`${label} ${count} 处`).join('、');
