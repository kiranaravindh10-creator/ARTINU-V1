export {};

declare global {
  interface Window {
    /** Set when the app has mounted; read by the boot-diagnostic panel (src/app/boot-shell.ts). */
    __ARTINUMounted?: boolean;
  }
}
