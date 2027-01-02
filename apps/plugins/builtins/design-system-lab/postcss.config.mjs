import tailwindcss from "@tailwindcss/postcss";

// Vite needs the original font paths to rebase the URLs in imported stylesheets.
export default { plugins: [tailwindcss({ optimize: process.env.NODE_ENV !== "development" })] };
