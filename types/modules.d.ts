declare module 'fontkit';
declare module 'svg-to-pdfkit' {
  const SVGtoPDF: (doc: PDFKit.PDFDocument, svg: string, x: number, y: number, options?: Record<string, unknown>) => void;
  export default SVGtoPDF;
}
declare module 'pdfkit/standard-fonts/Helvetica' {
  const font: Record<string, unknown>;
  export default font;
}
