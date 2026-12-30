import path from "node:path";
import fs from "node:fs/promises";
import MiniCssExtractPlugin from "mini-css-extract-plugin";
import type { Compiler } from "webpack";
import { createCompiler, runCompiler } from "./helpers/webpack";

// Since webpack 5.109, `experiments.css` defaults to "auto": CSS is built in, but
// webpack parses a .css file as JavaScript if any loader is applied to it.
describe("CSSLayeringPlugin with webpack's built-in CSS", () => {
  async function buildCss(compiler: Compiler): Promise<string> {
    const stats = await runCompiler(compiler);
    const cssFiles = Object.keys(stats.compilation.assets).filter((name) =>
      name.endsWith(".css"),
    );
    const contents = await Promise.all(
      cssFiles.map((name) =>
        fs.readFile(path.join(compiler.outputPath, name), "utf8"),
      ),
    );

    return contents.join("\n");
  }

  it("layers CSS when no CSS rule is configured", async () => {
    const css = await buildCss(
      createCompiler("native-css", "default", {
        layers: [{ name: "components", path: "**/matched.css" }],
      }),
    );

    expect(css).toMatch(/@layer components\s*\{\s*\.matched\s*\{/);
    expect(css).toMatch(/\.unmatched\s*\{/);
    expect(css).not.toMatch(/@layer components\s*\{\s*\.unmatched/);
  });

  // css-loader handles .scss only, so built-in CSS stays on for plain.css, while
  // base.css reaches css-loader through `composes` and must stay JavaScript.
  it("works next to css-loader when it is not used for .css files", async () => {
    const css = await buildCss(
      createCompiler(
        "native-css-mixed",
        "default",
        { layers: [{ name: "components", path: "**/*.{css,scss}" }] },
        {
          module: {
            rules: [
              {
                test: /\.scss$/,
                use: [
                  MiniCssExtractPlugin.loader,
                  {
                    loader: "css-loader",
                    options: { modules: { localIdentName: "[local]" } },
                  },
                ],
              },
            ],
          },
        },
        [new MiniCssExtractPlugin({ filename: "extracted.css" })],
      ),
    );

    expect(css).toMatch(/@layer components\s*\{\s*\.button\s*\{/);
    expect(css).toMatch(/@layer components\s*\{\s*\.plain\s*\{/);
    expect(css).toMatch(/\.base\s*\{/);
  });
});
