import { pdfFromJPEGPages } from './workshop-sheet-core.js?v=20261202-v28';

async function rasterPage(svg,widthMM,heightMM,dpi) {
  const preview = new Image();
  const url = URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try {
    preview.src = url;
    await preview.decode();
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(widthMM/25.4*dpi);
    canvas.height = Math.round(heightMM/25.4*dpi);
    canvas.getContext('2d').drawImage(preview,0,0,canvas.width,canvas.height);
    const blob = await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.97));
    if (!blob) throw new Error('无法生成图纸。');
    return {jpeg:new Uint8Array(await blob.arrayBuffer()),widthMM,heightMM,widthPixels:canvas.width,heightPixels:canvas.height};
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function svgPagesToPDF(pages,width,height,{dpi=240,cancelled=()=>false,onPage}={}) {
  const output=[];
  for (const [index,page] of pages.entries()) {
    if (cancelled()) return null;
    onPage?.(index+1,pages.length);
    output.push(await rasterPage(page,width,height,dpi));
  }
  return cancelled() ? null : pdfFromJPEGPages(output);
}
