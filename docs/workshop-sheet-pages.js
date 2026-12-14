export const MAX_SHEET_DETAILS = 8;

export function sheetPageRequests(value) {
  return new Map(Object.entries(value ?? {}).filter(([key,slot]) =>
    /^(section|profile|detail):.{1,128}$/s.test(key) && Number.isInteger(slot) && slot >= 1 && slot <= 24
  ).slice(0,24));
}

// Place requested cards first, then fill remaining space with automatic cards.
// The first slot always exists because it carries the dimensioned base views.
export function planSheetPages(items, requests = new Map(), firstCapacity = 4, capacity = 4) {
  const slots = new Map([[1,[]]]);
  const places = new Map();
  const ready = items.filter(({state})=>state==='ready');
  for(const manual of [true,false]) {
    for(const item of ready) {
      const requested = requests.get(item.key);
      if(Boolean(requested)!==manual) continue;
      let slot = requested || 1;
      while((slots.get(slot)?.length ?? 0)>=(slot===1 ? firstCapacity : capacity)) slot++;
      if(!slots.has(slot)) slots.set(slot,[]);
      slots.get(slot).push(item);
      places.set(item.key,{slot,requested,deferred:Boolean(requested && slot!==requested)});
    }
  }
  const pages = [...slots.entries()].sort(([a],[b])=>a-b).map(([slot,pageItems],index)=>({
    slot,number:index+1,items:pageItems,
  }));
  const numbers = new Map(pages.map(({slot,number})=>[slot,number]));
  const ledger = items.map(item=>{
    const placement = places.get(item.key);
    return placement ? {...item,...placement,page:numbers.get(placement.slot)} : {...item};
  });
  return {pages,ledger};
}
