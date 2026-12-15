declare module "epubjs" {
  const ePub: (data: ArrayBuffer, options?: Record<string, unknown>) => any;
  export default ePub;
}
