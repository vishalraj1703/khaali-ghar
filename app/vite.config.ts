import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  base: "./", // relative paths, so the build also works in a sub-folder (e.g. GitHub Pages)
});
