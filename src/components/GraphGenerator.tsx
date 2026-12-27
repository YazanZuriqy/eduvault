"use client";

import MathVisualStudio from "@/components/MathVisualStudio";

interface GraphGeneratorProps {
  onInsert: (dataUrl: string) => void;
}

const GraphGenerator = ({ onInsert }: GraphGeneratorProps) => (
  <MathVisualStudio onInsert={(dataUrl) => onInsert(dataUrl)} insertButtonLabel="إدراج الشكل في السؤال / الخيار" />
);

export default GraphGenerator;
