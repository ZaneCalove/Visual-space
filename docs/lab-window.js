// Preserve the original workspace, focus and selections while exploring a model.
export function openLabWindow(mount,options,label,className){
  const dialog=document.createElement('dialog');
  dialog.className=className;
  dialog.setAttribute('aria-labelledby',label);
  document.body.append(dialog);
  let unmount,closed=false;
  function close(){
    if(closed)return;
    closed=true;unmount?.();
    if(dialog.open)dialog.close();
    dialog.remove();
  }
  dialog.addEventListener('close',close,{once:true});
  dialog.addEventListener('click',event=>{if(event.target.closest('a[href^="#"]'))close();});
  try{
    dialog.showModal();
    unmount=mount(dialog,{...options,onClose:close});
    dialog.querySelector('[data-ml-close],[data-fl-close]').focus({preventScroll:true});
  }catch(error){close();throw error;}
  return close;
}
