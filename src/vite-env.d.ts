/// <reference types="vite/client" />

declare module 'replicad-opencascadejs/wasm?url' {
  const src: string;
  export default src;
}

declare module '*.wasm?url' {
  const src: string;
  export default src;
}
