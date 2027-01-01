declare module '@novnc/novnc' {
  export default class RFB extends EventTarget {
    constructor(el: HTMLElement, url: string, o?: { credentials?: { password: string }; shared?: boolean })
    scaleViewport: boolean
    viewOnly: boolean
    qualityLevel: number
    compressionLevel: number
    background: string
    focusOnClick: boolean
    showDotCursor: boolean
    sendKey(keysym: number, code: string | null, down?: boolean): void
    focus(): void
    disconnect(): void
  }
}
