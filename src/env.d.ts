/// <reference types="vite/client" />
declare module 'virtual:content' {
  const content: import('./game/types.ts').Content
  export default content
}
