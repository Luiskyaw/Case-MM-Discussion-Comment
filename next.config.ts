import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["exceljs", "pptxgenjs", "pdf-lib", "@pdf-lib/fontkit"],
};

export default nextConfig;
