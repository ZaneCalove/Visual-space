const distUrl = new URL('../docs/', import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') {
    return {url: new URL('vendor/three.module.js', distUrl).href, shortCircuit: true};
  }
  const result = await nextResolve(specifier, context);
  if (result.url.startsWith(distUrl.href)) {
    // Local test imports and cache-versioned browser imports share module instances.
    const url = new URL(result.url);
    url.searchParams.delete('v');
    return {...result, url: url.href};
  }
  return result;
}
