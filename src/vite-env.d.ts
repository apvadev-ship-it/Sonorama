/// <reference types="vite/client" />
interface Window {
  SonoramaLocal?: { saveText(name: string, text: string, mime: string): void };
}
