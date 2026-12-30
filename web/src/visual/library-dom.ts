export function get<T extends HTMLElement=HTMLElement>(selector:string) {
  const element=document.querySelector<T>(selector)
  if(!element)throw new Error('Missing control '+selector)
  return element
}

export function explain(error:unknown) {
  return error instanceof Error ? error.message : String(error)
}

export function esc(s:unknown) {
  return String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    .replaceAll('"','&quot;').replaceAll("'",'&#39;')
}
